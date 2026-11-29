<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['server.sql', 'business.sql'] as $file) {
            $sql = file_get_contents(database_path('schema/' . $file));
            $sql = preg_replace('/^--[^\n]*\n/m', '', $sql);
            foreach (explode(';', $sql) as $statement) {
                if (trim($statement) !== '') {
                    DB::unprepared($statement);
                }
            }
        }
    }

    public function down(): void
    {
        throw new LogicException('This migration also supports existing AMS databases. Restore a backup to roll it back.');
    }
};
