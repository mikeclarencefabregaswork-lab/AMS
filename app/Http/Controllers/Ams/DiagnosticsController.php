<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class DiagnosticsController
{
    public function __invoke(): Response
    {
        $user = ams_require_login(false);
        ams_require_administrator($user);
        $checks = [];
        $add = static function (string $name, bool $ok, string $detail) use (&$checks): void {
          $checks[] = ['name' => $name, 'ok' => $ok, 'detail' => $detail];
        };

        $add('PHP version', version_compare(PHP_VERSION, '8.3.0', '>='), PHP_VERSION);
        $add('PDO MySQL extension', extension_loaded('pdo_mysql'), extension_loaded('pdo_mysql') ? 'Loaded' : 'Not loaded');
        $add('JSON extension', extension_loaded('json'), extension_loaded('json') ? 'Loaded' : 'Not loaded');
        $add('Fileinfo extension', extension_loaded('fileinfo'), extension_loaded('fileinfo') ? 'Loaded' : 'Not loaded');
        $uploadLimit = (string) ini_get('upload_max_filesize');
        $postLimit = (string) ini_get('post_max_size');
        $add('File uploads', (bool) ini_get('file_uploads'), ini_get('file_uploads') ? 'Enabled' : 'Enable file_uploads');
        $add('upload_max_filesize', ini_parse_quantity($uploadLimit) >= AMS_MAX_UPLOAD_BYTES, $uploadLimit . ' (minimum 5M)');
        $postBytes = ini_parse_quantity($postLimit);
        $add('post_max_size', $postBytes === 0 || $postBytes >= AMS_MIN_POST_BYTES, $postLimit . ' (minimum 52M or unlimited)');

        try {
          $db = ams_db();
          $dbInfo = $db->query('SELECT DATABASE() AS database_name, VERSION() AS server_version')->fetch();
          $add('Database connection', true, 'Connected to ' . (string) ($dbInfo['database_name'] ?? 'unknown') . ' on MySQL/MariaDB ' . (string) ($dbInfo['server_version'] ?? 'unknown'));

          $packetRow = $db->query("SHOW VARIABLES LIKE 'max_allowed_packet'")->fetch();
          $packetBytes = (int) ($packetRow['Value'] ?? 0);
          $add('max_allowed_packet', $packetBytes >= 16 * 1024 * 1024, number_format($packetBytes / 1024 / 1024, 2) . ' MB (16 MB or higher recommended)');

          $requiredTables = [
            'asset_info',
            'rental_info',
            'tieup_info',
            'status_list',
            'category_list',
            'provider_list',
            'risk_list',
            'manufacturers',
            'suppliers',
            'dept_list',
            'ecri_list',
            'asset_history',
            'rental_history',
            'tieup_history',
            'ams_users',
            'ams_app_state',
            'audit_logs',
            'ams_file_blobs',
            'ams_notifications',
          ];
          foreach ($requiredTables as $table) {
            $exists = ams_table_exists($db, $table);
            $detail = $exists ? 'Present' : 'Missing — run php artisan migrate';
            if ($exists && in_array($table, ['asset_info', 'rental_info', 'tieup_info', 'ams_users'], true)) {
              $count = (int) $db->query("SELECT COUNT(*) AS total FROM `{$table}`")->fetch()['total'];
              $detail .= ' (' . number_format($count) . ' rows)';
            }
            $add('Table: ' . $table, $exists, $detail);
          }

          try {
            $state = ams_load_state();
            $encoded = json_encode($state, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
            $add(
              'Application state',
              true,
              number_format(count($state['assets'] ?? [])) . ' assets, ' .
                number_format(count($state['rental'] ?? [])) . ' rentals, ' .
                number_format(count($state['tieups'] ?? [])) . ' tie-ups; JSON size ' .
                number_format(strlen((string) $encoded) / 1024 / 1024, 2) . ' MB'
            );
          } catch (Throwable $exception) {
            $add('Application state', false, $exception->getMessage());
          }
        } catch (Throwable $exception) {
          $add('Database connection', false, $exception->getMessage());
        }

        $allPassed = array_reduce($checks, static fn(bool $carry, array $check): bool => $carry && $check['ok'], true);

        return response()->view('diagnostics', compact('user', 'checks', 'allPassed'));
    }
}
