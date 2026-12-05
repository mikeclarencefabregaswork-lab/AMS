<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class AssetsController
{
    public function __invoke(Request $request): Response
    {
        $user = ams_require_login();
        $method = $request->getMethod();
        if ($method !== 'POST') {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'POST']);
        }

        ams_require_csrf();
        ams_require_any_permission(['assets.manage', 'pms.manage']);
        $data = ams_read_json();
        $action = (string) ($data['action'] ?? 'create');
        if (!in_array($action, ['create', 'update'], true)) {
            return ams_json_response(['ok' => false, 'error' => 'Unsupported asset action.'], 422);
        }
        $input = is_array($data['asset'] ?? null) ? $data['asset'] : [];
        $assetId = ams_clean_string($input['assetId'] ?? $input['id'] ?? null, 64);
        if ($assetId === null) {
            return ams_json_response(['ok' => false, 'error' => 'Asset ID is required.'], 422);
        }

        try {
            $state = ams_load_state();
            if ($action === 'update') {
                $revision = $data['revision'] ?? null;
                $visible = ams_visible_state($state, $user);
                if (!is_string($revision) || !hash_equals(ams_collection_hash($visible['assets']), $revision)) {
                    return ams_json_response(['ok' => false, 'error' => 'The asset list changed. Reload before saving.'], 409);
                }
            }

            $storedId = DB::table('asset_info')->where('asset_id', $assetId)->value('asset_id');
            if ($storedId !== null && $storedId !== $assetId) {
                return ams_json_response(['ok' => false, 'error' => 'This Asset ID conflicts with an existing record.'], 409);
            }
            $existingIndex = -1;
            foreach ($state['assets'] as $index => $asset) {
                if (is_array($asset) && (string) ($asset['assetId'] ?? $asset['id'] ?? '') === $assetId) {
                    ams_require_department($user, $asset['departmentId'] ?? null);
                    $existingIndex = $index;
                    break;
                }
            }
            if ($action === 'create' && $existingIndex >= 0 && (int) ($state['assets'][$existingIndex]['isDeleted'] ?? 0) !== 1) {
                return ams_json_response(['ok' => false, 'error' => 'This Asset ID already exists.'], 409);
            }
            if ($action === 'update' && $existingIndex < 0) {
                return ams_json_response(['ok' => false, 'error' => 'The asset could not be found. Refresh and try again.'], 404);
            }

            $bizbox = ams_normalize_name(ams_clean_string($input['bizboxCode'] ?? null, 255));
            $serial = ams_normalize_name(ams_clean_string($input['serial'] ?? null, 255));
            foreach ($state['assets'] as $asset) {
                if (!is_array($asset) || (string) ($asset['assetId'] ?? $asset['id'] ?? '') === $assetId || (int) ($asset['isDeleted'] ?? 0) === 1) {
                    continue;
                }
                $sameBizbox = $bizbox !== '' && ams_normalize_name($asset['bizboxCode'] ?? null) === $bizbox;
                $sameSerial = $serial !== '' && ams_normalize_name($asset['serial'] ?? null) === $serial;
                if ($sameBizbox || $sameSerial) {
                    return ams_json_response(['ok' => false, 'error' => 'Asset ID, Bizbox Code, and serial number must be unique.'], 409);
                }
            }

            $now = date(DATE_ATOM);
            $existing = $existingIndex >= 0 && is_array($state['assets'][$existingIndex]) ? $state['assets'][$existingIndex] : [];
            $record = array_merge($existing, $input, [
                'id' => $assetId,
                'assetId' => $assetId,
                'isDeleted' => 0,
                'createdAt' => $existing['createdAt'] ?? $input['createdAt'] ?? $now,
                'updatedAt' => $now,
            ]);
            if (ams_clean_string($record['equipment'] ?? null, 255) === null) {
                return ams_json_response(['ok' => false, 'error' => 'Equipment name is required.'], 422);
            }

            $departmentId = ams_clean_string($record['departmentId'] ?? null, 64);
            ams_require_department($user, $departmentId);
            $departmentName = ams_name_by_id($state['departments'], $departmentId);
            $auditDescription = $this->assetAuditDescription($action, $state, $existing, $record, $assetId);
            $audit = [
                'id' => 'audit-' . bin2hex(random_bytes(10)),
                'timestamp' => $now,
                'action' => $action === 'create' ? 'CREATED' : 'UPDATED',
                'module' => 'Asset Registry',
                'description' => $auditDescription,
                'entityId' => $assetId,
                'assetId' => $assetId,
                'noteComment' => $auditDescription,
                'eventType' => $action === 'create' ? 'Added' : 'Edited',
                'auditSource' => 'asset-list',
                'userId' => (string) ($user['id'] ?? ''),
                'user' => (string) ($user['name'] ?? $user['username'] ?? 'User'),
                'username' => (string) ($user['username'] ?? ''),
                'departmentId' => $departmentId,
                'department' => $departmentName ?? 'Unassigned',
            ];

            $db = ams_db();
            $db->beginTransaction();
            try {
                $assetState = $state;
                $assetState['assets'] = [$record];
                ams_sync_assets($db, $assetState);
                ams_sync_audits($db, [$audit]);
                $db->commit();
            } catch (Throwable $exception) {
                $db->rollback();
                throw $exception;
            }

            if ($existingIndex >= 0) {
                $state['assets'][$existingIndex] = $record;
            } else {
                $state['assets'][] = $record;
            }
            array_unshift($state['audits'], $audit);
            $state['audits'] = array_slice($state['audits'], 0, 500);
            if (preg_match('/^AMS-([BEI])-(\d+)$/i', $assetId, $matches) === 1) {
                $prefix = strtoupper($matches[1]);
                $state['assetIdSequences'][$prefix] = max((int) ($state['assetIdSequences'][$prefix] ?? 0), (int) $matches[2]);
            }
            ams_try_store_state_json($db, $state);

            $visible = ams_visible_state($state, $user);
            return ams_json_response([
                'ok' => true,
                'assets' => $visible['assets'],
                'revisions' => ['assets' => ams_collection_hash($visible['assets'])],
                'asset' => $record,
                'audit' => $audit,
                'savedAt' => $now,
            ]);
        } catch (HttpResponseException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            $errorId = strtoupper(substr(bin2hex(random_bytes(6)), 0, 12));
            error_log('AMS asset save failed [' . $errorId . ']: ' . $exception->getMessage() . "\n" . $exception->getTraceAsString());
            return ams_json_response([
                'ok' => false,
                'error' => 'The database could not save this asset. Reference: ' . $errorId,
                'errorId' => $errorId,
            ], 500);
        }
    }

    private function assetAuditFieldLabels(): array
    {
        return [
            'bizboxCode' => 'Bizbox Code',
            'equipment' => 'Equipment',
            'model' => 'Model',
            'serial' => 'Serial Number',
            'categoryId' => 'Category',
            'ecriCode' => 'ECRI Code',
            'manufacturerId' => 'Manufacturer',
            'departmentId' => 'Department',
            'location' => 'Location',
            'supplierId' => 'Supplier',
            'purchaseDate' => 'Purchase Date',
            'value' => 'Purchase Price',
            'endOfWarranty' => 'End of Warranty',
            'expectedLifeMonths' => 'Expected Life (months)',
            'riskCodeId' => 'Risk Code',
            'ownerCategory' => 'Ownership',
            'providerId' => 'PMS Provider',
            'custodian' => 'Asset Custodian',
            'statusId' => 'Status',
            'pmsFrequency' => 'PMS Frequency',
            'lastPms' => 'Last PMS',
            'nextPms' => 'Next PMS',
        ];
    }

    private function assetAuditDisplayValue(array $state, string $field, mixed $value): string
    {
        if ($value === null || $value === '') {
            return '—';
        }
        $lookupCollections = [
            'categoryId' => 'categories',
            'manufacturerId' => 'manufacturers',
            'departmentId' => 'departments',
            'supplierId' => 'suppliers',
            'riskCodeId' => 'riskCodes',
            'providerId' => 'providers',
            'statusId' => 'statuses',
        ];
        if (isset($lookupCollections[$field])) {
            $resolved = ams_name_by_id($state[$lookupCollections[$field]] ?? [], (string) $value);
            if ($resolved !== null && trim($resolved) !== '') {
                return trim($resolved);
            }
        }
        if (is_bool($value)) {
            return $value ? 'Yes' : 'No';
        }
        if (is_array($value)) {
            $encoded = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
            return $encoded === false ? '—' : ams_limit_string($encoded, 180);
        }
        return ams_limit_string(trim(preg_replace('/\s+/u', ' ', (string) $value) ?? ''), 180) ?: '—';
    }

    private function assetAuditComparable(mixed $value): string
    {
        if ($value === null || $value === '') {
            return '';
        }
        if (is_array($value)) {
            ksort($value);
            return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) ?: '';
        }
        return trim((string) $value);
    }

    private function assetAuditDescription(string $action, array $state, array $existing, array $record, string $assetId): string
    {
        $labels = $this->assetAuditFieldLabels();
        $preferredFields = [
            'equipment',
            'bizboxCode',
            'serial',
            'model',
            'categoryId',
            'departmentId',
            'statusId',
            'supplierId',
            'location',
            'nextPms',
            'providerId',
            'custodian',
        ];
        if ($action === 'create') {
            $details = [];
            foreach ($preferredFields as $field) {
                if (!array_key_exists($field, $record) || $this->assetAuditComparable($record[$field]) === '') {
                    continue;
                }
                $details[] = $labels[$field] . ': ' . $this->assetAuditDisplayValue($state, $field, $record[$field]);
            }
            return 'Added Asset ' . $assetId . ($details ? '. Details: ' . implode('; ', $details) . '.' : '.');
        }

        $changes = [];
        foreach ($labels as $field => $label) {
            $oldValue = $existing[$field] ?? null;
            $newValue = $record[$field] ?? null;
            if ($this->assetAuditComparable($oldValue) === $this->assetAuditComparable($newValue)) {
                continue;
            }
            $changes[] = $label . ': “' . $this->assetAuditDisplayValue($state, $field, $oldValue)
                . '” → “' . $this->assetAuditDisplayValue($state, $field, $newValue) . '”';
        }
        if (!$changes) {
            return 'Updated Asset ' . $assetId . '. No business field values changed.';
        }
        $shown = array_slice($changes, 0, 12);
        $remaining = count($changes) - count($shown);
        return 'Updated Asset ' . $assetId . '. Changed fields: ' . implode('; ', $shown)
            . ($remaining > 0 ? '; and ' . $remaining . ' more field' . ($remaining === 1 ? '' : 's') : '') . '.';
    }
}
