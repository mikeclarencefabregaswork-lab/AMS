<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class NotificationsController
{
    public function __invoke(Request $request): Response
    {
        ams_require_login();
        $method = $request->getMethod();
        if ($method !== 'POST') {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'POST']);
        }

        ams_require_csrf();
        $data = ams_read_json();
        $action = (string) ($data['action'] ?? 'create');
        $db = ams_db();

        try {
            if ($action === 'sync-pms') {
                $items = is_array($data['notifications'] ?? null) ? array_slice($data['notifications'], 0, 200) : [];
                $db->beginTransaction();
                try {
                    // The notification center is exclusively for current PMS warnings.
                    $db->query('DELETE FROM ams_notifications');
                    $stmt = $db->prepare(
                        'INSERT INTO ams_notifications (id, title, message, is_read, route_name, created_at) VALUES (?, ?, ?, ?, ?, COALESCE(?, NOW()))'
                    );
                    $saved = 0;
                    foreach ($items as $item) {
                        if (!is_array($item)) {
                            continue;
                        }
                        $id = ams_clean_string($item['id'] ?? null, 64);
                        $title = ams_clean_string($item['title'] ?? null, 255);
                        if ($id === null || !str_starts_with($id, 'pms-') || $title === null) {
                            continue;
                        }
                        $message = ams_clean_string($item['message'] ?? null, 10000);
                        $isRead = ams_bool($item['read'] ?? false);
                        $route = ams_clean_string($item['route'] ?? null, 100);
                        $createdAt = ams_sql_datetime($item['createdAt'] ?? null);
                        ams_bind($stmt, 'sssiss', $id, $title, $message, $isRead, $route, $createdAt);
                        $stmt->execute();
                        $saved++;
                    }
                    if (ams_table_exists($db, 'ams_app_state')) {
                        $db->query("UPDATE ams_app_state SET state_json = '' WHERE id = 1");
                    }
                    $db->commit();
                    return ams_json_response(['ok' => true, 'saved' => $saved]);
                } catch (Throwable $exception) {
                    $db->rollback();
                    throw $exception;
                }
            }

            if ($action === 'create') {
                $item = is_array($data['notification'] ?? null) ? $data['notification'] : $data;
                $id = ams_clean_string($item['id'] ?? null, 64);
                $title = ams_clean_string($item['title'] ?? null, 255);
                if ($id === null || !str_starts_with($id, 'pms-') || $title === null) {
                    return ams_json_response(['ok' => false, 'error' => 'Only PMS warnings may be stored as notifications.'], 422);
                }
                $message = ams_clean_string($item['message'] ?? null, 10000);
                $isRead = ams_bool($item['read'] ?? false);
                $route = ams_clean_string($item['route'] ?? null, 100);
                $createdAt = ams_sql_datetime($item['createdAt'] ?? null);
                $stmt = $db->prepare(
                    'INSERT INTO ams_notifications (id, title, message, is_read, route_name, created_at) VALUES (?, ?, ?, ?, ?, COALESCE(?, NOW())) ON DUPLICATE KEY UPDATE title = VALUES(title), message = VALUES(message), is_read = VALUES(is_read), route_name = VALUES(route_name), created_at = VALUES(created_at)'
                );
                ams_bind($stmt, 'sssiss', $id, $title, $message, $isRead, $route, $createdAt);
                $stmt->execute();
                if (ams_table_exists($db, 'ams_app_state')) {
                    $db->query("UPDATE ams_app_state SET state_json = '' WHERE id = 1");
                }
                return ams_json_response(['ok' => true, 'id' => $id]);
            }

            if ($action === 'mark-read') {
                $ids = is_array($data['ids'] ?? null) ? array_values(array_filter(array_map(
                    static fn(mixed $id): ?string => ams_clean_string($id, 64),
                    $data['ids']
                ))) : [];
                $updated = 0;
                if ($ids === []) {
                    $updated = $db->exec('UPDATE ams_notifications SET is_read = 1 WHERE is_read = 0');
                } else {
                    $stmt = $db->prepare('UPDATE ams_notifications SET is_read = 1 WHERE id = ?');
                    foreach ($ids as $id) {
                        ams_bind($stmt, 's', $id);
                        $stmt->execute();
                        $updated += $stmt->rowCount();
                    }
                }
                if (ams_table_exists($db, 'ams_app_state')) {
                    $db->query("UPDATE ams_app_state SET state_json = '' WHERE id = 1");
                }
                return ams_json_response(['ok' => true, 'updated' => $updated]);
            }

            return ams_json_response(['ok' => false, 'error' => 'Unsupported notification action.'], 422);
        } catch (Throwable $exception) {
            $errorId = strtoupper(substr(bin2hex(random_bytes(6)), 0, 12));
            error_log('AMS notification save failed [' . $errorId . ']: ' . $exception->getMessage());
            return ams_json_response([
                'ok' => false,
                'error' => 'The notification could not be saved. Reference: ' . $errorId,
                'errorId' => $errorId,
            ], 500);
        }
    }
}
