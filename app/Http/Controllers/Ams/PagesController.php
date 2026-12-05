<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class PagesController
{
    public function login(Request $request): Response
    {
        if (ams_current_user() !== null) {
            return new RedirectResponse('app.php?page=dashboard');
        }

        $loginUsername = app()->isLocal() ? config('ams.login_username', '') : '';
        $localConnection = in_array($request->server('REMOTE_ADDR'), ['127.0.0.1', '::1'], true)
            && in_array($request->getHost(), ['localhost', '127.0.0.1', '[::1]'], true)
            && !$request->headers->has('Forwarded')
            && !$request->headers->has('X-Forwarded-For');

        return response()->view('login', [
            'csrfToken' => ams_csrf_token(),
            'loginUsername' => $loginUsername,
            'loginPassword' => $loginUsername !== '' && $localConnection
                ? config('ams.login_password', '')
                : '',
        ]);
    }

    public function workspace(Request $request): Response
    {
        $user = ams_require_login(false);
        $requested = $request->query('page', '');
        $initialRoute = in_array($requested, config('ams-pages'), true) ? $requested : '';
        $stateError = null;
        try {
            $initialState = ams_visible_state(ams_load_state(), $user);
        } catch (Throwable $exception) {
            $errorCode = strtoupper(bin2hex(random_bytes(5)));
            logger()->error('AMS-' . $errorCode . ' workspace bootstrap failed', ['exception' => $exception]);
            $initialState = $this->minimalState($user);
            $stateError = 'The database records could not be loaded. Open diagnostics.php after signing in and verify that php artisan migrate completed. Error code: AMS-' . $errorCode;
        }

        $flags = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;

        return response()->view('workspace', [
            'initialRoute' => $initialRoute,
            'bootstrapJson' => json_encode($initialState, $flags) ?: '{}',
            'revisionsJson' => json_encode(ams_state_revisions($initialState), $flags) ?: '{}',
            'userJson' => json_encode($user, $flags) ?: '{}',
            'errorJson' => json_encode($stateError, $flags) ?: 'null',
        ]);
    }

    public function page(Request $request): Response
    {
        ams_require_login(false);

        $page = $request->route()->defaults['page'];
        $query = $request->server->get('QUERY_STRING', '');

        return new RedirectResponse('app.php?page=' . $page . ($query !== '' ? '&' . $query : ''));
    }

    private function minimalState(array $sessionUser): array
    {
        $sessionUser['password'] = '';

        return [
            'version' => 1,
            'demoDatasetVersion' => 'database-unavailable',
            'userRightsVersion' => 'server-rights-v1',
            'schemaVersion' => 'AMS_v3.00',
            'assetIdSequences' => ['B' => 0, 'E' => 0, 'I' => 0],
            'manufacturerIdSequence' => 0,
            'departmentKeyIdSequence' => 0,
            'supplierKeyIdSequence' => 0,
            'assets' => [],
            'rental' => [],
            'tieups' => [],
            'statuses' => [],
            'categories' => [],
            'providers' => [],
            'riskCodes' => [],
            'manufacturers' => [],
            'suppliers' => [],
            'departments' => [],
            'ecri' => [],
            'documents' => [],
            'users' => [$sessionUser],
            'notifications' => [],
            'audits' => [],
        ];
    }
}
