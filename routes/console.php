<?php

use Illuminate\Support\Facades\Schedule;

Schedule::command('ams:backup-sql')
    ->dailyAt('02:00')
    ->appendOutputTo(storage_path('logs/sql-backup.log'));
