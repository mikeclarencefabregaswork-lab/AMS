<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class AuditLogController
{
    public function __invoke(Request $request): Response
    {
        $user = ams_require_login();
        if ($request->isMethod('POST')) {
            return $this->recordActivity($user);
        }

        ams_require_permission('audit.view');
        if ($request->getMethod() !== 'GET') {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'GET, POST']);
        }

        try {
            $source = $this->historySource($request->query('source', 'general'));
            $config = $this->historyConfig($source);
            $db = ams_db();

            if (!ams_table_exists($db, $config['table'])) {
                return ams_json_response([
                    'ok' => true,
                    'source' => $source,
                    'rows' => [],
                    'page' => 1,
                    'pageSize' => $this->historyPageSize($request->query('pageSize', 10)),
                    'totalRows' => 0,
                    'totalPages' => 1,
                    'start' => 0,
                    'end' => 0,
                    'firstRow' => 0,
                    'lastRow' => 0,
                ]);
            }

            $search = trim(ams_limit_string((string) $request->query('search', ''), 200));
            $pageSize = $this->historyPageSize($request->query('pageSize', 10));
            $page = $this->historyPositivePage($request->query('page', 1));
            $exportAll = filter_var($request->query('all', false), FILTER_VALIDATE_BOOLEAN);

            $conditions = [];
            $parameters = [];
            if (!ams_is_administrator($user)) {
                $departmentId = $user['departmentId'];
                $departmentName = ams_name_by_id(ams_load_state()['departments'], $departmentId);
                if (!is_string($departmentId) || $departmentId === '' || !$departmentName) {
                    $conditions[] = '1 = 0';
                } else {
                    $conditions[] = $source === 'general' ? 'BINARY department_id = BINARY ?' : 'BINARY department = BINARY ?';
                    $parameters[] = $source === 'general' ? $departmentId : $departmentName;
                }
            }
            if ($config['baseWhere'] !== '') {
                $conditions[] = '(' . $config['baseWhere'] . ')';
            }
            if ($search !== '') {
                $conditions[] = '(' . $config['search'] . ')';
                $parameters[] = '%' . ams_lower($search) . '%';
            }
            $whereSql = $conditions ? ' WHERE ' . implode(' AND ', $conditions) : '';

            $countStmt = $db->prepare('SELECT COUNT(*) AS total_rows FROM `' . $config['table'] . '`' . $whereSql);
            ams_bind($countStmt, str_repeat('s', count($parameters)), ...$parameters);
            $countStmt->execute();
            $countRow = $countStmt->fetch();
            $totalRows = max(0, (int) ($countRow['total_rows'] ?? 0));

            if ($exportAll && $totalRows > 100000) {
                return ams_json_response([
                    'ok' => false,
                    'error' => 'The filtered export is larger than 100,000 events. Narrow the search before exporting.',
                ], 422);
            }

            $totalPages = max(1, (int) ceil($totalRows / $pageSize));
            $page = min($page, $totalPages);
            $offset = $totalRows > 0 ? ($page - 1) * $pageSize : 0;
            $queryLimit = $exportAll ? $totalRows : $pageSize;
            $queryOffset = $exportAll ? 0 : $offset;

            $sql = 'SELECT ' . $config['select']
                . ' FROM `' . $config['table'] . '`'
                . $whereSql
                . ' ORDER BY ' . $config['order']
                . ' LIMIT ? OFFSET ?';
            $stmt = $db->prepare($sql);
            ams_bind($stmt, str_repeat('s', count($parameters)) . 'ii', ...[...$parameters, $queryLimit, $queryOffset]);
            $stmt->execute();

            $rows = [];
            foreach ($stmt as $index => $row) {
                $position = $queryOffset + $index + 1;
                $rows[] = match ($source) {
                    'asset' => $this->assetHistoryEvent($row, $position),
                    'rental', 'tieup' => $this->agreementHistoryEvent($source, $row, $position),
                    default => $this->generalHistoryEvent($row, $position),
                };
            }

            $end = $totalRows > 0 ? min($offset + $pageSize, $totalRows) : 0;
            return ams_json_response([
                'ok' => true,
                'source' => $source,
                'rows' => $rows,
                'page' => $exportAll ? 1 : $page,
                'pageSize' => $pageSize,
                'totalRows' => $totalRows,
                'totalPages' => $totalPages,
                'start' => $exportAll ? 0 : $offset,
                'end' => $exportAll ? count($rows) : $end,
                'firstRow' => $totalRows > 0 ? ($exportAll ? 1 : $offset + 1) : 0,
                'lastRow' => $exportAll ? count($rows) : $end,
            ]);
        } catch (Throwable $exception) {
            $errorId = strtoupper(substr(bin2hex(random_bytes(6)), 0, 12));
            error_log('AMS history page load failed [' . $errorId . ']: ' . $exception->getMessage());
            return ams_json_response([
                'ok' => false,
                'error' => 'The requested history could not be loaded. Reference: ' . $errorId,
                'errorId' => $errorId,
            ], 500);
        }
    }

    private function historyPageSize(mixed $value): int
    {
        $requested = filter_var($value, FILTER_VALIDATE_INT);
        return in_array($requested, [10, 25, 50, 100], true) ? $requested : 10;
    }

    private function historyPositivePage(mixed $value): int
    {
        $page = filter_var($value, FILTER_VALIDATE_INT);
        return is_int($page) && $page > 0 ? $page : 1;
    }

    private function recordActivity(array $user): Response
    {
        ams_require_csrf();
        $input = ams_read_json();
        $action = ams_clean_string($input['action'] ?? null, 30);
        $module = ams_clean_string($input['module'] ?? null, 30);
        $recordId = null;
        $department = $user['departmentId'] ?? null;

        if ($module === 'Barcode' && in_array($action, ['PRINTED', 'EXPORTED'], true)) {
            ams_require_permission('assets.view');
            $recordId = ams_clean_string($input['recordId'] ?? null, 64);
            $asset = $recordId !== null ? ams_find_record(ams_load_state()['assets'], $recordId) : null;
            if ($asset === null || ams_bool($asset['isDeleted'] ?? false)) {
                return ams_json_response(['ok' => false, 'error' => 'Asset not found.'], 404);
            }
            $recordId = $asset['id'];
            $department = $asset['departmentId'] ?? null;
            ams_require_department($user, $department);
            $description = 'Reported ' . strtolower($action) . ' barcode for ' . $recordId . '.';
        } elseif ($module === 'Reports' && $action === 'GENERATED') {
            ams_require_permission('reports.view');
            $description = 'Reported generating a workspace report.';
        } elseif ($module === 'Export' && $action === 'EXPORTED') {
            ams_require_any_permission(['assets.view', 'audit.view', 'reports.view', 'agreements.manage', 'database.manage']);
            $description = 'Reported exporting workspace records.';
        } else {
            return ams_json_response(['ok' => false, 'error' => 'Unsupported activity.'], 422);
        }

        $audit = ams_record_audit($user, $action, $module, $description, $recordId, $department);
        $audit['auditSource'] = 'client-activity';
        ams_sync_audits(ams_db(), [$audit]);

        return ams_json_response(['ok' => true], 201);
    }

    private function historySource(mixed $value): string
    {
        $source = strtolower(trim((string) $value));
        return in_array($source, ['general', 'asset', 'rental', 'tieup'], true)
            ? $source
            : 'general';
    }

    private function historyFingerprint(string $source, array $row, int $position): string
    {
        return $source . '-history-' . $position . '-' . substr(hash('sha256', json_encode($row, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) ?: ''), 0, 12);
    }

    private function generalHistoryDescription(array $row): string
    {
        $genericDescriptions = [
            'asset created',
            'asset updated',
            'asset deleted',
            'agreement created',
            'agreement updated',
            'agreement deleted',
            'record created',
            'record updated',
            'record deleted',
        ];
        foreach ([$row['description'] ?? null, $row['note_comment'] ?? null] as $candidate) {
            $description = trim((string) $candidate);
            if ($description !== '' && !in_array(ams_lower($description), $genericDescriptions, true)) {
                return $description;
            }
        }
        $action = strtoupper(trim((string) ($row['action_name'] ?? '')));
        $verb = in_array($action, ['ADD', 'ADDED', 'CREATE', 'CREATED'], true)
            ? 'Added'
            : (in_array($action, ['DELETE', 'DELETED'], true) ? 'Deleted' : 'Updated');
        $module = trim((string) ($row['module_name'] ?? 'Record')) ?: 'Record';
        $recordId = trim((string) ($row['entity_id'] ?? $row['asset_id'] ?? ''));
        return $verb . ' ' . $module . ($recordId !== '' ? ' record ' . $recordId : ' record')
            . '. This event was recorded before detailed field-change logging was enabled.';
    }

    private function generalHistoryEvent(array $row, int $position): array
    {
        return [
            'id' => (string) ($row['id'] ?? $this->historyFingerprint('general', $row, $position)),
            'source' => 'general',
            'timestamp' => $row['log_timestamp'] ?? null,
            'action' => $row['action_name'] ?? null,
            'module' => $row['module_name'] ?? null,
            'description' => $this->generalHistoryDescription($row),
            'entityId' => $row['entity_id'] ?? null,
            'assetId' => $row['asset_id'] ?? null,
            'noteComment' => $row['note_comment'] ?? null,
            'eventType' => $row['event_type'] ?? null,
            'auditSource' => $row['audit_source'] ?? null,
            'userId' => $row['user_id'] ?? null,
            'user' => $row['user_name'] ?: ($row['username'] ?? null),
            'username' => $row['username'] ?? null,
            'departmentId' => $row['department_id'] ?? null,
            'department' => $row['department_name'] ?? null,
            'serviceDate' => ams_legacy_date($row['service_date'] ?? null),
            'serviceType' => $row['service_type'] ?? null,
            'biomedRef' => $row['biomed_ref'] ?? null,
            'documentRef' => $row['document_ref'] ?? null,
            'laborCost' => ams_nullable_number($row['labor_cost'] ?? null),
            'partCost' => ams_nullable_number($row['part_cost'] ?? null),
        ];
    }

    private function assetHistoryEvent(array $row, int $position): array
    {
        return [
            'id' => $this->historyFingerprint('asset', $row, $position),
            'source' => 'asset',
            'timestamp' => $row['post_date'] ?? null,
            'assetId' => $row['asset_id'] ?? null,
            'description' => $row['asset_note'] ?? null,
            'noteComment' => $row['asset_note'] ?? null,
            'serviceDate' => ams_legacy_date($row['service_date'] ?? null),
            'serviceType' => $row['service_type'] ?? null,
            'biomedRef' => $row['biomed_ref'] ?? null,
            'documentRef' => $row['document_ref'] ?? null,
            'username' => $row['username'] ?? null,
            'user' => $row['username'] ?: 'Unknown user',
            'department' => $row['department'] ?? null,
            'assetCustodian' => $row['asset_custodian'] ?? null,
            'laborCost' => ams_nullable_number($row['labor_cost'] ?? null),
            'partCost' => ams_nullable_number($row['part_cost'] ?? null),
        ];
    }

    private function agreementHistoryEvent(string $source, array $row, int $position): array
    {
        return [
            'id' => $this->historyFingerprint($source, $row, $position),
            'source' => $source,
            'timestamp' => $row['post_date'] ?? null,
            'reportNumber' => $row['report_number'] ?? null,
            'equipmentName' => $row['equipment_name'] ?? null,
            'serialNumber' => $row['serial_number'] ?? null,
            'department' => $row['department'] ?? null,
            'serviceDate' => ams_legacy_date($row['service_date'] ?? null),
            'serviceType' => $row['service_type'] ?? null,
            'particulars' => $row['particulars'] ?? null,
            'description' => $row['particulars'] ?? null,
            'noteComment' => $row['particulars'] ?? null,
            'username' => $row['username'] ?? null,
            'user' => $row['username'] ?: 'Unknown user',
        ];
    }

    private function historyConfig(string $source): array
    {
        return match ($source) {
            'asset' => [
                'table' => 'asset_history',
                'select' => 'asset_id, asset_note, post_date, service_date, service_type, biomed_ref, document_ref, username, department, asset_custodian, labor_cost, part_cost',
                'order' => 'post_date DESC',
                'search' => "LOWER(CONCAT_WS(' ', asset_id, asset_note, post_date, service_date, service_type, biomed_ref, document_ref, username, department, asset_custodian)) LIKE ?",
                'baseWhere' => '',
            ],
            'rental' => [
                'table' => 'rental_history',
                'select' => 'report_number, post_date, equipment_name, serial_number, department, service_date, service_type, particulars, username',
                'order' => 'post_date DESC',
                'search' => "LOWER(CONCAT_WS(' ', report_number, post_date, equipment_name, serial_number, department, service_date, service_type, particulars, username)) LIKE ?",
                'baseWhere' => '',
            ],
            'tieup' => [
                'table' => 'tieup_history',
                'select' => 'report_number, post_date, equipment_name, serial_number, department, service_date, service_type, particulars, username',
                'order' => 'post_date DESC',
                'search' => "LOWER(CONCAT_WS(' ', report_number, post_date, equipment_name, serial_number, department, service_date, service_type, particulars, username)) LIKE ?",
                'baseWhere' => '',
            ],
            default => [
                'table' => 'audit_logs',
                'select' => 'id, log_timestamp, action_name, module_name, description, entity_id, asset_id, note_comment, event_type, audit_source, user_id, user_name, username, department_id, department_name, service_date, service_type, biomed_ref, document_ref, labor_cost, part_cost',
                'order' => 'log_timestamp DESC',
                'search' => "LOWER(CONCAT_WS(' ', log_timestamp, action_name, module_name, description, entity_id, asset_id, note_comment, event_type, audit_source, user_name, username, department_name, service_date, service_type, biomed_ref, document_ref)) LIKE ?",
                'baseWhere' => "UPPER(TRIM(COALESCE(action_name, ''))) IN ('ADD','ADDED','CREATE','CREATED','UPDATE','UPDATED','EDIT','EDITED','DELETE','DELETED')
                    AND LOWER(TRIM(COALESCE(module_name, ''))) NOT IN ('asset history','asset history entry','rental history','rental history entry','tie-up history','tie-up history entry','tieup history','tieup history entry')
                    AND LOWER(TRIM(COALESCE(audit_source, ''))) NOT IN ('asset-history','asset_history','rental-history','rental_history','tieup-history','tieup_history','tie-up-history','tie_up_history')",
            ],
        };
    }
}
