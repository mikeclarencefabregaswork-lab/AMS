<?php

declare(strict_types=1);

namespace App\Ams;

use Illuminate\Support\Facades\DB;
use RuntimeException;
use SplFileInfo;
use Symfony\Component\Process\Process;

final class SqlBackup
{
    private const RETENTION = 14;

    public function latest(): ?SplFileInfo
    {
        $backups = $this->backups($this->directory());

        return isset($backups[0]) ? new SplFileInfo($backups[0]) : null;
    }

    public function createDaily(): string
    {
        $directory = $this->directory(create: true);
        $lock = fopen($directory . '/.backup.lock', 'c');
        if ($lock === false) {
            throw new RuntimeException('Could not open the SQL backup lock.');
        }

        try {
            if (!flock($lock, LOCK_EX | LOCK_NB)) {
                throw new RuntimeException('Another SQL backup is already running.');
            }

            $filename = 'ams-' . now()->toDateString() . '.sql';
            $destination = $directory . '/' . $filename;
            if (!in_array($destination, $this->backups($directory), true)) {
                $this->writeDump($directory, $destination);
            }

            foreach (array_slice($this->backups($directory), self::RETENTION) as $expired) {
                if (!unlink($expired)) {
                    throw new RuntimeException('Could not remove an old SQL backup.');
                }
            }

            return $filename;
        } finally {
            fclose($lock);
        }
    }

    private function directory(bool $create = false): ?string
    {
        $path = (string) config('ams-backup.directory');
        if ($path === '' || !str_starts_with($path, '/')) {
            throw new RuntimeException('The SQL backup directory must be an absolute path.');
        }

        if ($create && !is_dir($path) && !@mkdir($path, 0700, true) && !is_dir($path)) {
            throw new RuntimeException('Could not create the SQL backup directory.');
        }

        $directory = realpath($path);
        if ($directory === false) {
            if ($create) {
                throw new RuntimeException('Could not resolve the SQL backup directory.');
            }

            return null;
        }

        $public = realpath(public_path());
        if ($public !== false && ($directory === $public || str_starts_with($directory, $public . '/'))) {
            throw new RuntimeException('The SQL backup directory must be outside the public web root.');
        }

        return $directory;
    }

    private function backups(?string $directory): array
    {
        if ($directory === null) {
            return [];
        }

        $entries = scandir($directory, SCANDIR_SORT_DESCENDING);
        if ($entries === false) {
            throw new RuntimeException('Could not read the SQL backup directory.');
        }

        $backups = [];
        foreach ($entries as $entry) {
            if (preg_match('/\Aams-\d{4}-\d{2}-\d{2}\.sql\z/', $entry) !== 1) {
                continue;
            }

            $path = $directory . '/' . $entry;
            if (!is_link($path) && is_file($path) && is_readable($path) && filesize($path) > 0) {
                $backups[] = $path;
            }
        }

        return $backups;
    }

    private function writeDump(string $directory, string $destination): void
    {
        $connection = DB::connection()->getConfig();
        if (!in_array($connection['driver'], ['mysql', 'mariadb'], true)) {
            throw new RuntimeException('SQL backups require a MySQL or MariaDB connection.');
        }

        $dump = tempnam($directory, '.ams-dump-');
        $credentials = false;
        try {
            $credentials = tempnam(sys_get_temp_dir(), 'ams-db-');
            if ($dump === false || $credentials === false || dirname($dump) !== $directory) {
                throw new RuntimeException('Could not allocate temporary files for the SQL backup.');
            }

            $socket = $connection['unix_socket'] ?? '';
            $options = [
                'user' => $connection['username'] ?? '',
                'password' => $connection['password'] ?? '',
                'protocol' => $socket === '' ? 'TCP' : 'SOCKET',
            ] + ($socket === '' ? [
                'host' => $connection['host'] ?? '127.0.0.1',
                'port' => $connection['port'] ?? '3306',
            ] : ['socket' => $socket]);

            $contents = "[client]\n";
            foreach ($options as $key => $value) {
                $escaped = addcslashes((string) $value, "\\\"\n\r\t\x08");
                $contents .= $key . '="' . $escaped . '"' . "\n";
            }
            if (file_put_contents($credentials, $contents) !== strlen($contents)) {
                throw new RuntimeException('Could not write temporary database connection settings.');
            }

            $binary = (string) config('ams-backup.dump_binary');
            $version = new Process([$binary, '--version'], timeout: 10);
            $version->mustRun();
            $isMariaDb = stripos($version->getOutput(), 'MariaDB') !== false;
            $arguments = [
                $binary, '--defaults-file=' . $credentials,
                '--single-transaction', '--skip-lock-tables', '--quick', '--hex-blob',
                '--no-tablespaces', '--default-character-set=utf8mb4',
                '--result-file=' . $dump,
            ];
            if (!$isMariaDb) {
                $arguments[] = '--set-gtid-purged=OFF';
            }
            $ca = $connection['options'][\Pdo\Mysql::ATTR_SSL_CA] ?? null;
            if ($ca && $socket === '') {
                $arguments[] = '--ssl-ca=' . $ca;
                $arguments[] = $isMariaDb ? '--ssl-verify-server-cert' : '--ssl-mode=VERIFY_IDENTITY';
            }
            $arguments[] = '--';
            $arguments[] = $connection['database'];

            $process = new Process($arguments, timeout: 3600);
            $process->run();
            if (!$process->isSuccessful()) {
                throw new RuntimeException('The SQL dump failed: ' . trim($process->getErrorOutput()));
            }

            clearstatcache(true, $dump);
            if (!(filesize($dump) > 0) || !rename($dump, $destination)) {
                throw new RuntimeException('Could not publish the completed SQL backup.');
            }
        } finally {
            if ($credentials !== false) {
                unlink($credentials);
            }
            if ($dump !== false && is_file($dump)) {
                unlink($dump);
            }
        }
    }
}
