<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use InvalidArgumentException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class StateController
{
    public function __invoke(Request $request): Response
    {
        $user = ams_require_login();
        $method = $request->getMethod();

        if ($method === 'GET') {
            try {
                return ams_json_response([
                    'ok' => true,
                    'state' => ams_load_state(),
                    'user' => $user,
                    'csrfToken' => ams_csrf_token(),
                ]);
            } catch (Throwable $exception) {
                error_log('AMS state load failed: ' . $exception->getMessage());
                return ams_json_response(['ok' => false, 'error' => 'The application data could not be loaded. Check the database installation.'], 500);
            }
        }

        if (!in_array($method, ['PUT', 'POST'], true)) {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'GET, PUT, POST']);
        }

        ams_require_csrf();
        $data = ams_read_json();
        if (($data['action'] ?? '') === 'reset') {
            ams_require_permission('database.manage');
            try {
                $reset = ams_reset_state();
                return ams_json_response(['ok' => true, 'state' => $reset, 'savedAt' => date(DATE_ATOM)]);
            } catch (Throwable $exception) {
                error_log('AMS state reset failed: ' . $exception->getMessage());
                return ams_json_response(['ok' => false, 'error' => 'The SQL baseline could not be restored.'], 500);
            }
        }
        $state = $data['state'] ?? $data;
        if (!is_array($state)) {
            return ams_json_response(['ok' => false, 'error' => 'Invalid application state.'], 422);
        }

        try {
            $current = ams_load_state();
            $permissionMap = [
                'assets' => ['assets.manage', 'pms.manage'],
                'rental' => ['agreements.manage'],
                'tieups' => ['agreements.manage'],
                'documents' => ['documents.manage'],
                'users' => ['database.manage'],
                'statuses' => ['database.manage'],
                'categories' => ['database.manage'],
                'providers' => ['database.manage'],
                'riskCodes' => ['database.manage'],
                'manufacturers' => ['database.manage'],
                'suppliers' => ['database.manage'],
                'departments' => ['database.manage'],
                'ecri' => ['database.manage'],
            ];
            foreach ($permissionMap as $collection => $permissions) {
                $before = json_encode($current[$collection] ?? [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
                $after = json_encode($state[$collection] ?? [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
                if (!hash_equals(hash('sha256', (string) $before), hash('sha256', (string) $after))) {
                    ams_require_any_permission($permissions);
                }
            }
            $saved = ams_save_state($state, $current);
            return ams_json_response([
                'ok' => true,
                'savedAt' => date(DATE_ATOM),
                'revision' => hash('sha256', json_encode($saved, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)),
            ]);
        } catch (InvalidArgumentException $exception) {
            return ams_json_response(['ok' => false, 'error' => $exception->getMessage()], 422);
        } catch (HttpResponseException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            $errorId = strtoupper(substr(bin2hex(random_bytes(6)), 0, 12));
            error_log('AMS state save failed [' . $errorId . ']: ' . $exception->getMessage() . "\n" . $exception->getTraceAsString());
            return ams_json_response([
                'ok' => false,
                'error' => 'The database could not save this change. Reference: ' . $errorId,
                'errorId' => $errorId,
            ], 500);
        }
    }
}
