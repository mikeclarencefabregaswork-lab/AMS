<?php

declare(strict_types=1);

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpFoundation\RedirectResponse;

const AMS_MAX_JSON_BYTES = 50 * 1024 * 1024;
const AMS_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const AMS_MIN_POST_BYTES = 52 * 1024 * 1024;

function ams_db(): PDO
{
    return DB::connection()->getPdo();
}

function ams_bind(PDOStatement $statement, string $types, mixed ...$values): void
{
    foreach ($values as $index => $value) {
        $type = match (true) {
            $value === null => PDO::PARAM_NULL,
            $types[$index] === 'i' => PDO::PARAM_INT,
            $types[$index] === 'b' => PDO::PARAM_LOB,
            default => PDO::PARAM_STR,
        };
        $statement->bindValue($index + 1, $value, $type);
    }
}

function ams_json_response(array $payload, int $status = 200, array $headers = []): JsonResponse
{
    return response()->json(
        $payload,
        $status,
        $headers,
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE,
    );
}

function ams_read_json(): array
{
    $raw = request()->getContent();
    if ((int) request()->header('Content-Length', 0) > AMS_MAX_JSON_BYTES || strlen($raw) > AMS_MAX_JSON_BYTES) {
        throw new HttpResponseException(ams_json_response(['ok' => false, 'error' => 'Request is too large.'], 413));
    }
    if (trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        throw new HttpResponseException(ams_json_response(['ok' => false, 'error' => 'Invalid JSON request.'], 400));
    }
    return $decoded;
}

function ams_csrf_token(): string
{
    return request()->session()->token();
}

function ams_require_csrf(): void
{
    $provided = request()->header('X-CSRF-Token') ?? request()->request->get('csrf_token');
    if (!is_string($provided) || !hash_equals(ams_csrf_token(), $provided)) {
        throw new HttpResponseException(ams_json_response(
            ['ok' => false, 'error' => 'Security token validation failed. Refresh and try again.'], 419,
        ));
    }
}

function ams_start_user_session(Request $request, array $row, bool $remember = false, ?string $awsSession = null): array
{
    $request->session()->regenerate(true);
    $request->session()->forget(['login_attempts', 'remember_until', 'aws_sso_session']);
    if ($awsSession !== null) {
        $request->session()->put('aws_sso_session', $awsSession);
    }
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

    return $user;
}

function ams_aws_session_active(string $session): bool
{
    $key = config('ams.aws_sso.key');
    $url = config('ams.aws_sso.url');
    abort_unless(is_string($key) && $key !== '' && is_string($url) && $url !== '', 503, 'AWS sign-in is temporarily unavailable.');

    try {
        $response = Http::acceptJson()->withoutRedirecting()->connectTimeout(2)->timeout(5)
            ->withHeaders(['X-AWS-Signature' => hash_hmac('sha256', "session:$session", $key)])
            ->post(rtrim($url, '/') . '/sso/ams/session', ['session' => $session]);
    } catch (ConnectionException) {
        abort(503, 'AWS sign-in is temporarily unavailable.');
    }

    abort_unless(in_array($response->status(), [204, 401], true), 503, 'AWS sign-in is temporarily unavailable.');

    return $response->status() === 204;
}

function ams_current_user(): ?array
{
    $request = request();
    if ($request->attributes->has('ams_current_user')) {
        return $request->attributes->get('ams_current_user');
    }

    $session = $request->session()->get('ams_user');
    if (!is_array($session) || empty($session['id'])) {
        return null;
    }

    $row = DB::table('ams_users')->where('id', $session['id'])->first();
    $awsSession = $request->session()->get('aws_sso_session');
    if (!$row || !(bool) $row->active || (is_string($awsSession) && !ams_aws_session_active($awsSession))) {
        $request->session()->invalidate();
        $request->session()->regenerateToken();
        $request->attributes->set('ams_current_user', null);
        return null;
    }

    $user = ams_user_record((array) $row);
    unset($user['password'], $user['createdAt'], $user['updatedAt']);
    $user['signedInAt'] = $session['signedInAt'] ?? null;
    $request->attributes->set('ams_current_user', $user);
    return $user;
}

function ams_require_login(bool $json = true): array
{
    $user = ams_current_user();
    if ($user !== null) {
        return $user;
    }
    if ($json) {
        throw new HttpResponseException(ams_json_response(
            ['ok' => false, 'error' => 'Your session has expired.', 'loginUrl' => '../index.php'], 401,
        ));
    }
    $target = rawurlencode(request()->getRequestUri());
    throw new HttpResponseException(new RedirectResponse('index.php?reason=session&return=' . $target));
}

function ams_lower(string $value): string
{
    return function_exists('mb_strtolower') ? mb_strtolower($value, 'UTF-8') : strtolower($value);
}

function ams_limit_string(string $value, int $maxLength): string
{
    return function_exists('mb_substr') ? mb_substr($value, 0, $maxLength, 'UTF-8') : substr($value, 0, $maxLength);
}

function ams_has_permission(string $permission): bool
{
    $user = ams_current_user();
    if ($user === null || !ams_bool($user['active'] ?? false)) {
        return false;
    }
    if (ams_normalize_role((string) ($user['role'] ?? '')) === 'system administrator') {
        return true;
    }
    $permissions = is_array($user['permissions'] ?? null) ? $user['permissions'] : [];
    return in_array($permission, $permissions, true);
}

function ams_normalize_role(string $role): string
{
    return ams_lower(trim($role));
}

function ams_is_administrator(array $user): bool
{
    return ams_normalize_role((string) ($user['role'] ?? '')) === 'system administrator';
}

function ams_in_department(array $user, mixed $departmentId): bool
{
    return ams_is_administrator($user)
        || (is_string($departmentId) && $departmentId !== '' && $departmentId === ($user['departmentId'] ?? null));
}

function ams_require_department(array $user, mixed $departmentId): void
{
    if (!ams_in_department($user, $departmentId)) {
        throw new HttpResponseException(ams_json_response(['ok' => false, 'error' => 'This record is outside your assigned department.'], 403));
    }
}

function ams_require_administrator(array $user): void
{
    if (!ams_is_administrator($user)) {
        throw new HttpResponseException(ams_json_response(['ok' => false, 'error' => 'Only system administrators can perform this action.'], 403));
    }
}

function ams_find_record(array $records, string $id): ?array
{
    foreach ($records as $record) {
        if (is_array($record) && strcasecmp((string) ($record['assetId'] ?? $record['id'] ?? ''), $id) === 0) {
            return $record;
        }
    }

    return null;
}

function ams_require_permission(string $permission): void
{
    if (!ams_has_permission($permission)) {
        throw new HttpResponseException(ams_json_response(['ok' => false, 'error' => 'You do not have permission to perform this action.'], 403));
    }
}

function ams_require_any_permission(array $permissions): void
{
    foreach ($permissions as $permission) {
        if (is_string($permission) && ams_has_permission($permission)) {
            return;
        }
    }
    throw new HttpResponseException(ams_json_response(['ok' => false, 'error' => 'You do not have permission to perform this action.'], 403));
}

function ams_clean_string(mixed $value, int $maxLength = 255): ?string
{
    if (!is_scalar($value)) {
        return null;
    }
    $text = trim((string) $value);
    if ($text === '') {
        return null;
    }
    $placeholder = ams_lower($text);
    if (in_array($placeholder, ['null', 'n/a', 'na', 'click and select one', '-/', 'none'], true)) {
        return null;
    }
    return ams_limit_string($text, $maxLength);
}


function ams_sql_datetime(mixed $value): ?string
{
    $text = ams_clean_string($value, 60);
    if ($text === null || $text === '0000-00-00' || $text === '0000-00-00 00:00:00') {
        return null;
    }
    $timestamp = strtotime($text);
    return $timestamp === false ? null : date('Y-m-d H:i:s', $timestamp);
}

function ams_legacy_date(mixed $value): ?string
{
    $text = ams_clean_string($value, 40);
    if ($text === null || str_starts_with($text, '0000-00-00')) {
        return null;
    }
    if (preg_match('/^\d{5}(?:\.\d+)?$/', $text) === 1) {
        $days = (int) floor((float) $text);
        if ($days >= 20000 && $days <= 80000) {
            $origin = new DateTimeImmutable('1899-12-30', new DateTimeZone('UTC'));
            return $origin->modify('+' . $days . ' days')->format('Y-m-d');
        }
    }
    $formats = ['Y-m-d', 'Y/m/d', 'm/d/Y', 'd/m/Y'];
    foreach ($formats as $format) {
        $date = DateTimeImmutable::createFromFormat('!' . $format, $text);
        if ($date instanceof DateTimeImmutable && $date->format($format) === $text) {
            return $date->format('Y-m-d');
        }
    }
    $timestamp = strtotime($text);
    return $timestamp === false ? null : date('Y-m-d', $timestamp);
}

function ams_bool(mixed $value): int
{
    return filter_var($value, FILTER_VALIDATE_BOOL) ? 1 : 0;
}

function ams_table_exists(PDO $db, string $table): bool
{
    $stmt = $db->prepare('SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1');
    ams_bind($stmt, 's', $table);
    $stmt->execute();
    return (bool) $stmt->fetch(PDO::FETCH_NUM);
}

function ams_table_columns(PDO $db, string $table): array
{
    $stmt = $db->prepare('SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?');
    ams_bind($stmt, 's', $table);
    $stmt->execute();
    $columns = [];
    foreach ($stmt as $row) {
        $columns[(string) $row['column_name']] = true;
    }
    return $columns;
}

function ams_fetch_all(PDO $db, string $sql): array
{
    $result = $db->query($sql);
    return $result ? $result->fetchAll() : [];
}

function ams_log_security_event(string $action, string $description, ?string $entityId = null): void
{
    try {
        $db = ams_db();
        if (!ams_table_exists($db, 'audit_logs')) {
            return;
        }
        $user = ams_current_user();
        $id = 'audit-' . bin2hex(random_bytes(10));
        $timestamp = date('Y-m-d H:i:s');
        $module = 'Authentication';
        $username = (string) ($user['username'] ?? 'guest');
        $userName = (string) ($user['name'] ?? 'Guest');
        $entityId = $entityId ?? (string) ($user['id'] ?? '');
        $eventType = ucfirst(strtolower($action));
        $stmt = $db->prepare(
            'INSERT INTO audit_logs (id, log_timestamp, action_name, module_name, description, entity_id, user_id, user_name, username, event_type, audit_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $source = 'server-auth';
        $userId = (string) ($user['id'] ?? '');
        ams_bind($stmt, 'sssssssssss', $id, $timestamp, $action, $module, $description, $entityId, $userId, $userName, $username, $eventType, $source);
        $stmt->execute();
    } catch (Throwable $exception) {
        error_log('AMS audit write failed: ' . $exception->getMessage());
    }
}
