<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use App\Ams\SqlBackup;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class SqlBackupController
{
    public function __invoke(Request $request, SqlBackup $backups): Response
    {
        $user = ams_require_login();
        if (!ams_bool($user['active'] ?? false) || ams_normalize_role((string) ($user['role'] ?? '')) !== 'system administrator') {
            return ams_json_response(['ok' => false, 'error' => 'Only system administrators can access SQL backups.'], 403);
        }

        try {
            $backup = $backups->latest();
            if ($request->boolean('download')) {
                return $backup === null
                    ? ams_json_response(['ok' => false, 'error' => 'No daily SQL backup is available yet.'], 404)
                    : new BinaryFileResponse(
                        $backup,
                        headers: ['Content-Type' => 'application/sql', 'Cache-Control' => 'no-store, private'],
                        public: false,
                        contentDisposition: 'attachment',
                    );
            }

            return ams_json_response([
                'ok' => true,
                'backup' => $backup === null ? null : [
                    'filename' => $backup->getFilename(),
                    'createdAt' => Carbon::createFromTimestamp($backup->getMTime(), config('app.timezone'))->toIso8601String(),
                ],
            ]);
        } catch (Throwable $exception) {
            report($exception);

            return ams_json_response(['ok' => false, 'error' => 'Could not access daily SQL backups.'], 500);
        }
    }
}
