<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Throwable;

final class ProfileController
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = ams_require_login();
        ams_require_csrf();
        $input = ams_read_json();
        foreach (['name', 'email'] as $key) {
            if (is_string($input[$key] ?? null)) {
                $input[$key] = trim($input[$key]);
            }
        }

        $validator = Validator::make($input, [
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('ams_users')->ignore($user['id'])],
        ], ['email.unique' => 'That email address is already assigned to another user.']);
        if ($validator->fails()) {
            return ams_json_response(['ok' => false, 'error' => $validator->errors()->first()], 422);
        }

        try {
            $saved = DB::transaction(fn () => $this->save($user['id'], $validator->validated()));
        } catch (UniqueConstraintViolationException $exception) {
            return ams_json_response(['ok' => false, 'error' => 'That email address is already assigned to another user.'], 422);
        } catch (Throwable $exception) {
            report($exception);

            return ams_json_response(['ok' => false, 'error' => 'The profile could not be saved. Please try again.'], 500);
        }
        if ($saved === null) {
            return ams_json_response(['ok' => false, 'error' => 'Your session has expired.'], 401);
        }

        $sessionUser = array_replace($user, Arr::only($saved['profile'], ['name', 'email', 'initials']));
        $request->session()->put('ams_user', $sessionUser);

        return ams_json_response(['ok' => true, 'user' => $sessionUser] + $saved);
    }

    private function save(string $id, array $input): ?array
    {
        $account = DB::table('ams_users')->where('id', $id);
        $before = (array) (clone $account)->lockForUpdate()->first();
        if (!$before || !(bool) $before['active']) {
            return null;
        }

        if ($before['name'] === $input['name'] && $before['email'] === $input['email']) {
            return $this->result(ams_user_record($before), null, ams_load_state());
        }

        DB::table('ams_app_state')->where('id', 1)->lockForUpdate()->first(['id']);
        $state = ams_load_state();
        $words = preg_split('/\s+/u', $input['name'], -1, PREG_SPLIT_NO_EMPTY);
        $initials = mb_strtoupper(implode('', array_map(
            static fn (string $word): string => mb_substr($word, 0, 1),
            array_slice($words, 0, 2),
        )));
        $now = now();
        $account->update($input + ['initials' => $initials, 'updated_at' => $now]);

        $profile = ams_user_record((array) $account->first());
        $updatedFields = [];
        if ($profile['name'] !== $before['name']) {
            $updatedFields[] = 'display name';
        }
        if ($profile['email'] !== $before['email']) {
            $updatedFields[] = 'email address';
        }
        $description = 'Updated ' . implode(' and ', $updatedFields) . '.';
        $audit = [
            'id' => 'audit-' . bin2hex(random_bytes(10)),
            'timestamp' => $now->toAtomString(),
            'action' => 'UPDATED',
            'module' => 'Profile',
            'description' => $description,
            'entityId' => $id,
            'noteComment' => $description,
            'eventType' => 'Edited',
            'userId' => $id,
            'user' => $profile['name'],
            'username' => $profile['username'],
            'departmentId' => $profile['departmentId'],
            'department' => ams_name_by_id($state['departments'], $profile['departmentId']) ?? 'Unassigned',
        ];
        $db = ams_db();
        ams_sync_audits($db, [$audit]);

        $index = array_search($id, array_column($state['users'], 'id'), true);
        if ($index === false) {
            $state['users'][] = $profile;
        } else {
            $state['users'][$index] = $profile;
        }
        $state['audits'] = array_slice([$audit, ...$state['audits']], 0, 500);
        ams_store_state_json($db, $state);

        return $this->result($profile, $audit, $state);
    }

    private function result(array $profile, ?array $audit, array $state): array
    {
        $users = ams_visible_state($state, ams_require_login())['users'];
        return [
            'profile' => $profile,
            'audit' => $audit,
            'users' => $users,
            'revisions' => ['users' => ams_collection_hash($users)],
        ];
    }
}
