<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use DateTimeImmutable;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use PDO;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

final class HistoryController
{
    public function __invoke(Request $request): Response
    {
        $user = ams_require_login();
        $method = $request->getMethod();
        if ($method !== 'POST') {
            return ams_json_response(['ok' => false, 'error' => 'Method not allowed.'], 405, ['Allow' => 'POST']);
        }

        ams_require_csrf();
        $data = ams_read_json();
        $source = strtolower(trim((string) ($data['source'] ?? '')));
        if (!in_array($source, ['asset', 'rental', 'tieup'], true)) {
            return ams_json_response(['ok' => false, 'error' => 'Unsupported history source.'], 422);
        }

        if ($source === 'asset') {
            ams_require_any_permission(['assets.manage', 'pms.manage']);
        } else {
            ams_require_permission('agreements.manage');
        }

        $recordId = ams_clean_string($data['recordId'] ?? null, 100);
        $entry = is_array($data['entry'] ?? null) ? $data['entry'] : [];
        if ($recordId === null) {
            return ams_json_response(['ok' => false, 'error' => 'The related record is required.'], 422);
        }

        try {
            $state = ams_load_state();
            $collection = $source === 'asset' ? 'assets' : ($source === 'tieup' ? 'tieups' : 'rental');
            $record = $this->historyFindRecord(is_array($state[$collection] ?? null) ? $state[$collection] : [], $recordId);
            if ($record === null) {
                return ams_json_response(['ok' => false, 'error' => 'The related record could not be found. Refresh and try again.'], 404);
            }

            ams_require_department($user, $record['departmentId'] ?? null);

            $serviceDate = ams_legacy_date($entry['serviceDate'] ?? null);
            if ($serviceDate === null || $serviceDate > date('Y-m-d')) {
                return ams_json_response(['ok' => false, 'error' => 'Choose a valid service date that is not in the future.'], 422);
            }

            $serviceTypeInput = ams_clean_string($entry['serviceType'] ?? null, 100);
            $allowedServiceTypes = [
                'Preventive Maintenance',
                'Corrective Repair',
                'Inspection',
                'Calibration',
                'Installation',
                'Breakdown or Incident',
                'Transfer or Reassignment',
                'Other Service',
            ];
            if ($serviceTypeInput === null || !in_array($serviceTypeInput, $allowedServiceTypes, true)) {
                return ams_json_response(['ok' => false, 'error' => 'Choose a valid service type.'], 422);
            }
            $serviceTypeStored = $this->historyStorageServiceType($serviceTypeInput);

            $usernameLimit = $source === 'asset' ? 20 : 50;
            $username = ams_clean_string($user['username'] ?? $user['name'] ?? null, $usernameLimit) ?? 'user';
            $department = ams_name_by_id(is_array($state['departments'] ?? null) ? $state['departments'] : [], $record['departmentId'] ?? null);
            $db = ams_db();
            $postDate = $this->historyUniquePostDate($db, $source === 'rental' ? 'rental_history' : ($source === 'tieup' ? 'tieup_history' : 'asset_history'));

            if ($source === 'asset') {
                $notes = ams_clean_string($entry['notes'] ?? $entry['particulars'] ?? null, 1200);
                if ($notes === null) {
                    return ams_json_response(['ok' => false, 'error' => 'Enter a note or comment for this history entry.'], 422);
                }

                $assetId = ams_clean_string($record['assetId'] ?? $record['id'] ?? null, 20);
                if ($assetId === null) {
                    throw new RuntimeException('The asset has no valid Asset ID.');
                }
                $biomedRef = ams_clean_string($entry['biomedRef'] ?? null, 25) ?? '';
                $documentRef = ams_clean_string($entry['documentRef'] ?? null, 25) ?? '';
                $custodian = ams_clean_string($record['custodian'] ?? null, 100);
                $departmentValue = ams_clean_string($department, 80);
                $partCost = round((float) ($entry['partCost'] ?? 0), 0);
                $laborCost = round((float) ($entry['laborCost'] ?? 0), 0);
                if ($partCost < 0 || $laborCost < 0 || !is_finite($partCost) || !is_finite($laborCost)) {
                    return ams_json_response(['ok' => false, 'error' => 'Part and labor costs must be zero or a positive amount.'], 422);
                }

                $stmt = $db->prepare(
                    'INSERT INTO asset_history (asset_id, asset_note, post_date, service_date, service_type, biomed_ref, document_ref, username, department, asset_custodian, labor_cost, part_cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                );
                ams_bind(
                    $stmt,
                    'ssssssssssdd',
                    $assetId,
                    $notes,
                    $postDate,
                    $serviceDate,
                    $serviceTypeStored,
                    $biomedRef,
                    $documentRef,
                    $username,
                    $departmentValue,
                    $custodian,
                    $laborCost,
                    $partCost
                );
                $stmt->execute();

                $history = [
                    'id' => 'asset-history-' . bin2hex(random_bytes(10)),
                    'source' => 'asset',
                    'entryType' => 'asset-service',
                    'timestamp' => $postDate,
                    'postDate' => $postDate,
                    'action' => $serviceTypeStored,
                    'module' => 'Asset History',
                    'description' => $notes,
                    'entityId' => (string) ($record['id'] ?? $assetId),
                    'assetId' => $assetId,
                    'noteComment' => $notes,
                    'notes' => $notes,
                    'eventType' => $serviceTypeStored,
                    'serviceDate' => $serviceDate,
                    'serviceType' => $serviceTypeStored,
                    'displayServiceType' => $serviceTypeInput,
                    'biomedRef' => $biomedRef,
                    'documentRef' => $documentRef,
                    'username' => $username,
                    'user' => $username,
                    'department' => $departmentValue,
                    'assetCustodian' => $custodian,
                    'laborCost' => $laborCost,
                    'partCost' => $partCost,
                    'auditSource' => 'asset-history',
                ];
            } else {
                $particulars = ams_clean_string($entry['particulars'] ?? $entry['notes'] ?? null, 900);
                if ($particulars === null) {
                    return ams_json_response(['ok' => false, 'error' => 'Enter the particulars for this history entry.'], 422);
                }
                $reportNo = ams_clean_string($entry['reportNo'] ?? null, 25);
                if ($reportNo === null) {
                    return ams_json_response(['ok' => false, 'error' => 'Enter a report number.'], 422);
                }

                $table = $source === 'tieup' ? 'tieup_history' : 'rental_history';
                $duplicate = $db->prepare("SELECT 1 FROM `{$table}` WHERE LOWER(TRIM(COALESCE(report_number, ''))) = LOWER(?) LIMIT 1");
                ams_bind($duplicate, 's', $reportNo);
                $duplicate->execute();
                if ($duplicate->fetch(PDO::FETCH_NUM) !== false) {
                    return ams_json_response(['ok' => false, 'error' => 'That report number is already in use.'], 409);
                }

                $equipment = ams_clean_string($record['equipment'] ?? null, 100);
                $serial = ams_clean_string($record['serial'] ?? null, 50) ?? '';
                $departmentValue = ams_clean_string($department, 100);
                $stmt = $db->prepare(
                    "INSERT INTO `{$table}` (report_number, post_date, equipment_name, serial_number, department, service_date, service_type, particulars, username) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
                );
                ams_bind(
                    $stmt,
                    'sssssssss',
                    $reportNo,
                    $postDate,
                    $equipment,
                    $serial,
                    $departmentValue,
                    $serviceDate,
                    $serviceTypeStored,
                    $particulars,
                    $username
                );
                $stmt->execute();

                $agreementLabel = $source === 'tieup' ? 'Tie-up' : 'Rental';
                $history = [
                    'id' => $source . '-history-' . bin2hex(random_bytes(10)),
                    'source' => $source,
                    'entryType' => 'agreement-service',
                    'agreementType' => $agreementLabel,
                    'timestamp' => $postDate,
                    'postDate' => $postDate,
                    'action' => $serviceTypeStored,
                    'module' => $agreementLabel . ' History',
                    'description' => $particulars,
                    'entityId' => (string) ($record['id'] ?? $serial),
                    'reportNo' => $reportNo,
                    'reportNumber' => $reportNo,
                    'equipmentName' => $equipment,
                    'agreementSerial' => $serial,
                    'serialNumber' => $serial,
                    'department' => $departmentValue,
                    'serviceDate' => $serviceDate,
                    'serviceType' => $serviceTypeStored,
                    'displayServiceType' => $serviceTypeInput,
                    'particulars' => $particulars,
                    'noteComment' => $particulars,
                    'notes' => $particulars,
                    'username' => $username,
                    'user' => $username,
                    'auditSource' => $source . '-history',
                ];
            }

            // Keep the optional browser bootstrap cache coherent for the individual
            // record-history pages. The authoritative row remains in its history table.
            $history['departmentId'] = $record['departmentId'] ?? null;
            $state['audits'] = [
                $history,
                ...array_values(array_filter(
                    is_array($state['audits'] ?? null) ? $state['audits'] : [],
                    static fn(mixed $item): bool => !is_array($item) || (string) ($item['id'] ?? '') !== (string) $history['id']
                )),
            ];
            $state['audits'] = array_slice($state['audits'], 0, 500);
            ams_try_store_state_json($db, $state);

            return ams_json_response([
                'ok' => true,
                'source' => $source,
                'history' => $history,
                'savedAt' => $postDate,
            ]);
        } catch (HttpResponseException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            $errorId = strtoupper(substr(bin2hex(random_bytes(6)), 0, 12));
            error_log('AMS history entry save failed [' . $errorId . ']: ' . $exception->getMessage() . "\n" . $exception->getTraceAsString());
            return ams_json_response([
                'ok' => false,
                'error' => 'The database could not save this history entry. Reference: ' . $errorId,
                'errorId' => $errorId,
            ], 500);
        }
    }

    /**
     * Keep service labels inside the supplied legacy VARCHAR(20) columns without
     * requiring a schema migration on an existing XAMPP installation.
     */
    private function historyStorageServiceType(string $value): string
    {
        return match ($value) {
            'Preventive Maintenance' => 'PMS',
            'Breakdown or Incident' => 'Breakdown/Incident',
            'Transfer or Reassignment' => 'Transfer/Reassign',
            default => ams_limit_string($value, 20),
        };
    }

    private function historyFindRecord(array $items, string $recordId): ?array
    {
        foreach ($items as $item) {
            if (!is_array($item) || (int) ($item['isDeleted'] ?? 0) === 1) {
                continue;
            }
            if ((string) ($item['id'] ?? '') === $recordId || (string) ($item['assetId'] ?? '') === $recordId) {
                return $item;
            }
        }
        return null;
    }

    private function historyUniquePostDate(PDO $db, string $table): string
    {
        if (!in_array($table, ['rental_history', 'tieup_history'], true)) {
            return date('Y-m-d H:i:s');
        }

        $candidate = new DateTimeImmutable('now');
        $check = $db->prepare("SELECT 1 FROM `{$table}` WHERE post_date = ? LIMIT 1");
        for ($attempt = 0; $attempt < 120; $attempt++) {
            $value = $candidate->modify('+' . $attempt . ' seconds')->format('Y-m-d H:i:s');
            ams_bind($check, 's', $value);
            $check->execute();
            if ($check->fetch(PDO::FETCH_NUM) === false) {
                return $value;
            }
        }

        // The column is VARCHAR(50), so a microsecond suffix is a safe last resort
        // and keeps lexical newest-first ordering intact.
        return (new DateTimeImmutable('now'))->format('Y-m-d H:i:s.u');
    }
}
