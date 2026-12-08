<?php

declare(strict_types=1);

use App\Http\Controllers\Ams\AssetsController;
use App\Http\Controllers\Ams\AuditLogController;
use App\Http\Controllers\Ams\AuthController;
use App\Http\Controllers\Ams\AwsSsoController;
use App\Http\Controllers\Ams\DiagnosticsController;
use App\Http\Controllers\Ams\FilesController;
use App\Http\Controllers\Ams\HistoryController;
use App\Http\Controllers\Ams\NotificationsController;
use App\Http\Controllers\Ams\PagesController;
use App\Http\Controllers\Ams\ProfileController;
use App\Http\Controllers\Ams\SqlBackupController;
use App\Http\Controllers\Ams\StateController;
use App\Http\Middleware\AmsStateLock;
use Illuminate\Support\Facades\Route;

Route::get('/', [PagesController::class, 'login']);
Route::get('/index.php', [PagesController::class, 'login'])->name('login');
Route::get('/app.php', [PagesController::class, 'workspace'])->middleware(AmsStateLock::class)->name('workspace');
Route::get('/diagnostics.php', DiagnosticsController::class);

Route::middleware('throttle:30,1')->group(function (): void {
    Route::get('/auth/aws/start', [AwsSsoController::class, 'start'])->name('aws-sso.start');
    Route::get('/auth/aws/callback', [AwsSsoController::class, 'callback'])->name('aws-sso.callback');
});

foreach (config('ams-pages') as $page) {
    Route::get('/' . $page . '.php', [PagesController::class, 'page'])->defaults('page', $page);
}

Route::prefix('api')->group(function (): void {
    Route::any('/auth.php', AuthController::class);
    Route::put('/profile.php', ProfileController::class)->middleware(AmsStateLock::class);
    Route::any('/state.php', StateController::class)->middleware(AmsStateLock::class);
    Route::get('/sql-backup.php', SqlBackupController::class);
    Route::any('/assets.php', AssetsController::class)->middleware(AmsStateLock::class);
    Route::any('/history.php', HistoryController::class)->middleware(AmsStateLock::class);
    Route::any('/files.php', FilesController::class)->middleware(AmsStateLock::class);
    Route::any('/notifications.php', NotificationsController::class);
    Route::any('/audit-log.php', AuditLogController::class);
});
