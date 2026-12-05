<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;
use PDOException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class StateController
{
    public function __invoke(Request $request): Response
    {
        $user = ams_require_login();
        $method = $request->getMethod();

        if (!in_array($method, ['GET', 'PUT', 'POST'], true)) {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'GET, PUT, POST']);
        }

        if ($method !== 'GET') {
            ams_require_csrf();
            $data = ams_read_json();
            if (($data['action'] ?? '') === 'reset') {
                return ams_json_response(['ok' => false, 'error' => 'Use a daily SQL backup to recover the database.'], 410);
            }
        }

        try {
            $current = ams_load_state();
            $visible = ams_visible_state($current, $user);
            if ($method === 'GET') {
                return ams_json_response([
                    'ok' => true,
                    'state' => $visible,
                    'revisions' => ams_state_revisions($visible),
                    'user' => $user,
                    'csrfToken' => ams_csrf_token(),
                ]);
            }

            $changes = $data['changes'] ?? null;
            $revisions = $data['revisions'] ?? null;
            if (!is_array($changes) || !is_array($revisions)) {
                return ams_json_response(['ok' => false, 'error' => 'Reload the workspace before saving.'], 409);
            }

            $updated = $current;
            foreach ($changes as $collection => $records) {
                if (!isset(AMS_STATE_PERMISSIONS[$collection]) || !is_array($records) || !array_is_list($records)) {
                    return ams_json_response(['ok' => false, 'error' => 'Invalid workspace collection.'], 422);
                }

                ams_require_any_permission(AMS_STATE_PERMISSIONS[$collection]);
                $scoped = in_array($collection, ['assets', 'rental', 'tieups'], true);
                if (!$scoped) {
                    ams_require_administrator($user);
                }

                $revision = $revisions[$collection] ?? null;
                if (!is_string($revision) || !hash_equals(ams_collection_hash($visible[$collection]), $revision)) {
                    return ams_json_response(['ok' => false, 'error' => 'These records changed since you opened the workspace. Reload before saving.'], 409);
                }

                $updated[$collection] = $this->mergeCollection($collection, $current[$collection], $records, $user, $scoped);
            }

            if ($changes) {
                ams_save_state($updated, $current, ams_state_change_audits($current, $updated, array_keys($changes), $user));
            }
            $saved = $changes ? ams_visible_state(ams_load_state(), $user) : $visible;

            return ams_json_response([
                'ok' => true,
                'state' => $saved,
                'revisions' => ams_state_revisions($saved),
            ]);
        } catch (InvalidArgumentException $exception) {
            return ams_json_response(['ok' => false, 'error' => $exception->getMessage()], 422);
        } catch (HttpResponseException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            if ($exception instanceof PDOException && (int) ($exception->errorInfo[1] ?? 0) === 1062) {
                return ams_json_response(['ok' => false, 'error' => 'A record already uses one of these unique values.'], 409);
            }
            report($exception);
            return ams_json_response(['ok' => false, 'error' => 'The workspace could not load or save these records.'], 500);
        }
    }

    private function mergeCollection(string $collection, array $current, array $records, array $user, bool $scoped): array
    {
        $existing = [];
        foreach ($current as $record) {
            $existing[mb_strtolower((string) ams_record_key($collection, $record))] = $record;
        }
        $incoming = [];
        foreach ($records as $record) {
            $id = is_array($record) ? ams_record_key($collection, $record) : null;
            $key = mb_strtolower($id ?? '');
            if ($key === '' || isset($incoming[$key]) || ($collection === 'assets' && ($record['id'] ?? null) !== $id)) {
                throw new InvalidArgumentException('Every record must have a unique, valid ID.');
            }
            if ($scoped) {
                if (ams_clean_string($id, 64) !== $id || ($record['id'] ?? null) !== $id) {
                    throw new InvalidArgumentException('Invalid workspace record ID.');
                }
                $idColumn = $collection === 'assets' ? 'asset_id' : 'record_id';
                $table = match ($collection) {
                    'assets' => 'asset_info',
                    'rental' => 'rental_info',
                    'tieups' => 'tieup_info',
                };
                if (!isset($existing[$key])) {
                    $storedId = DB::table($table)->where($idColumn, $id)->value($idColumn);
                    if ($storedId !== null) {
                        throw new InvalidArgumentException('This ID conflicts with an existing record.');
                    }
                }
                if (isset($existing[$key])) {
                    ams_require_department($user, $existing[$key]['departmentId'] ?? null);
                    if (ams_record_key($collection, $existing[$key]) !== $id) {
                        throw new InvalidArgumentException('An existing record ID cannot change.');
                    }
                }
                ams_require_department($user, $record['departmentId'] ?? null);
            }
            $incoming[$key] = $record;
        }

        // Assets and agreements are removed by setting their soft-delete flag.
        return $scoped ? array_values(array_replace($existing, $incoming)) : $records;
    }
}
