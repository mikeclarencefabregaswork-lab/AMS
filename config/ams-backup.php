<?php

return [
    'directory' => env('AMS_SQL_BACKUP_DIR', storage_path('app/private/sql-backups')),
    'dump_binary' => env('AMS_SQL_DUMP_BINARY', 'mysqldump'),
];
