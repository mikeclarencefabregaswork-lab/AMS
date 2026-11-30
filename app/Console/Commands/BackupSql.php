<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Ams\SqlBackup;
use Illuminate\Console\Command;
use Throwable;

final class BackupSql extends Command
{
    protected $signature = 'ams:backup-sql';

    protected $description = 'Save a private daily SQL backup of the AMS database';

    public function handle(SqlBackup $backup): int
    {
        try {
            $this->info('Daily SQL backup available: ' . $backup->createDaily());

            return self::SUCCESS;
        } catch (Throwable $exception) {
            $this->error($exception->getMessage());

            return self::FAILURE;
        }
    }
}
