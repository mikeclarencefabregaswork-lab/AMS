<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class AuthController
{
    public function __invoke(Request $request): Response
    {
        $method = $request->getMethod();
        if ($method === 'GET') {
            $user = ams_current_user();
            return ams_json_response([
                'ok' => true,
                'authenticated' => $user !== null,
                'user' => $user,
                'csrfToken' => ams_csrf_token(),
            ]);
        }

        if ($method !== 'POST') {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'GET, POST']);
        }

        $data = ams_read_json();
        ams_require_csrf();
        $action = strtolower((string) ($data['action'] ?? 'login'));

        if ($action === 'logout') {
            ams_require_login();
            ams_require_csrf();
            $user = ams_current_user();
            ams_log_security_event('LOGOUT', ((string) ($user['name'] ?? 'User')) . ' signed out');
            $request->session()->invalidate();
            $request->session()->regenerateToken();
            return ams_json_response(['ok' => true]);
        }

        $username = ams_lower(trim((string) ($data['username'] ?? '')));
        $password = (string) ($data['password'] ?? '');
        $remember = filter_var($data['remember'] ?? false, FILTER_VALIDATE_BOOL);
        if ($username === '' || $password === '') {
            return ams_json_response(['ok' => false, 'error' => 'Enter your username and password.'], 422);
        }

        $now = time();
        $attempts = $request->session()->get('login_attempts', []);
        $attempts = array_values(array_filter(is_array($attempts) ? $attempts : [], static fn($time): bool => is_int($time) && $time > time() - 300));
        if (count($attempts) >= 5) {
            return ams_json_response(['ok' => false, 'error' => 'Too many sign-in attempts. Try again after five minutes.'], 429);
        }

        try {
            $db = ams_db();
            $stmt = $db->prepare('SELECT id, name, username, email, role_name, department_id, active, permissions_json, password_hash, initials FROM ams_users WHERE LOWER(username) = ? LIMIT 1');
            ams_bind($stmt, 's', $username);
            $stmt->execute();
            $row = $stmt->fetch();
        } catch (Throwable $exception) {
            error_log('AMS login database error: ' . $exception->getMessage());
            return ams_json_response(['ok' => false, 'error' => 'The sign-in service is unavailable. Check the database configuration.'], 503);
        }

        if (!$row || !(bool) $row['active'] || !password_verify($password, (string) $row['password_hash'])) {
            $attempts[] = $now;
            $request->session()->put('login_attempts', $attempts);
            ams_log_security_event('LOGIN_FAILED', 'Failed sign-in attempt for username ' . $username, $username);
            return ams_json_response(['ok' => false, 'error' => 'Incorrect username or password.'], 401);
        }

        $request->session()->regenerate(true);
        $request->session()->forget(['login_attempts', 'remember_until']);
        $permissions = json_decode((string) ($row['permissions_json'] ?? '[]'), true);
        $user = [
            'id' => (string) $row['id'],
            'name' => (string) $row['name'],
            'username' => (string) $row['username'],
            'email' => $row['email'],
            'role' => $row['role_name'],
            'departmentId' => $row['department_id'],
            'active' => true,
            'permissions' => is_array($permissions) ? $permissions : [],
            'initials' => $row['initials'],
            'signedInAt' => date(DATE_ATOM),
        ];
        $request->session()->put('ams_user', $user);
        if ($remember) {
            $request->session()->put('remember_until', time() + 30 * 24 * 60 * 60);
        }
        ams_log_security_event('LOGIN', $user['name'] . ' signed in', $user['id']);

        return ams_json_response([
            'ok' => true,
            'user' => $user,
            'csrfToken' => ams_csrf_token(),
        ]);
    }
}
