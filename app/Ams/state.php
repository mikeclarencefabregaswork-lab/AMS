<?php

declare(strict_types=1);

function ams_normalize_name(?string $value): string
{
    return ams_lower(trim((string) $value));
}

function ams_reference_collection(array $rows, string $nameColumn, string $prefix, ?string $idColumn = null, ?string $activeColumn = null): array
{
    $items = [];
    $position = 0;
    foreach ($rows as $row) {
        $name = ams_clean_string($row[$nameColumn] ?? null, 255);
        if ($name === null) {
            continue;
        }
        $position++;
        $rawId = $idColumn !== null ? ($row[$idColumn] ?? null) : null;
        $id = $rawId !== null && $rawId !== ''
            ? $prefix . '-' . preg_replace('/[^A-Za-z0-9_-]+/', '-', (string) $rawId)
            : $prefix . '-' . $position;
        $active = $activeColumn !== null && array_key_exists($activeColumn, $row)
            ? !in_array(ams_lower((string) $row[$activeColumn]), ['0', 'inactive', 'disabled', 'false'], true)
            : true;
        $items[] = ['id' => $id, 'name' => $name, 'active' => $active];
    }
    return $items;
}

function ams_reference_map(array $items): array
{
    $map = [];
    foreach ($items as $item) {
        $map[ams_normalize_name((string) ($item['name'] ?? ''))] = (string) ($item['id'] ?? '');
    }
    return $map;
}

function ams_distinct_values(PDO $db, array $sources): array
{
    $values = [];
    foreach ($sources as [$table, $column]) {
        if (!ams_table_exists($db, $table)) {
            continue;
        }
        foreach (ams_fetch_all($db, "SELECT DISTINCT `{$column}` AS value FROM `{$table}`") as $row) {
            $value = ams_clean_string($row['value'] ?? null, 255);
            if ($value !== null) {
                $values[ams_normalize_name($value)] = $value;
            }
        }
    }
    return array_values($values);
}

function ams_append_simple_references(array &$items, array $values, string $prefix): void
{
    $known = ams_reference_map($items);
    $position = count($items);
    foreach ($values as $value) {
        $name = ams_clean_string($value, 255);
        if ($name === null || isset($known[ams_normalize_name($name)])) {
            continue;
        }
        $position++;
        $id = $prefix . '-derived-' . $position;
        $items[] = ['id' => $id, 'name' => $name, 'active' => true];
        $known[ams_normalize_name($name)] = $id;
    }
}

/**
 * Split legacy asset_category values that sometimes contain both the equipment
 * classification and the actual category, for example "Laptop|IT Equipment".
 * The category is always the final non-empty segment; the first segment is used
 * only as an equipment-name fallback.
 *
 * @return array{equipment:?string,category:?string}
 */
function ams_split_legacy_asset_category(mixed $value): array
{
    $raw = ams_clean_string($value === null ? null : (string) $value, 255);
    if ($raw === null) {
        return ['equipment' => null, 'category' => null];
    }

    $parts = array_values(array_filter(
        array_map(static fn(string $part): string => trim($part), explode('|', $raw)),
        static fn(string $part): bool => $part !== ''
    ));

    if (count($parts) < 2) {
        return ['equipment' => null, 'category' => $raw];
    }

    return [
        'equipment' => ams_clean_string($parts[0], 255),
        'category' => ams_clean_string($parts[count($parts) - 1], 255),
    ];
}

function ams_authoritative_categories(PDO $db): array
{
    $columns = ams_table_columns($db, 'category_list');
    return ams_reference_collection(
        ams_fetch_all($db, 'SELECT * FROM category_list ORDER BY category_name'),
        'category_name',
        'category',
        isset($columns['id']) ? 'id' : null,
        isset($columns['active']) ? 'active' : null
    );
}

/**
 * Keep the Category setup page authoritative to category_list. Older cached
 * application states could contain values derived from asset_info.asset_category
 * such as "Laptop|IT Equipment". Those are remapped to the real category
 * ("IT Equipment") without adding synthetic category rows.
 */
function ams_reconcile_authoritative_categories(array $state, PDO $db): array
{
    $categories = ams_authoritative_categories($db);
    $categoryMap = ams_reference_map($categories);

    $cachedCategoryNames = [];
    foreach (($state['categories'] ?? []) as $item) {
        if (!is_array($item)) {
            continue;
        }
        $id = ams_clean_string($item['id'] ?? null, 100);
        $name = ams_clean_string($item['name'] ?? null, 255);
        if ($id !== null && $name !== null) {
            $cachedCategoryNames[$id] = $name;
        }
    }

    $legacyCategoryByAssetId = [];
    if (ams_table_exists($db, 'asset_info')) {
        foreach (ams_fetch_all($db, 'SELECT asset_id, asset_category FROM asset_info') as $row) {
            $assetId = ams_clean_string($row['asset_id'] ?? null, 64);
            if ($assetId !== null) {
                $legacyCategoryByAssetId[$assetId] = $row['asset_category'] ?? null;
            }
        }
    }

    foreach (($state['assets'] ?? []) as &$asset) {
        if (!is_array($asset)) {
            continue;
        }
        $assetId = ams_clean_string($asset['assetId'] ?? $asset['id'] ?? null, 64);
        $legacyValue = $assetId !== null && array_key_exists($assetId, $legacyCategoryByAssetId)
            ? $legacyCategoryByAssetId[$assetId]
            : ($cachedCategoryNames[(string) ($asset['categoryId'] ?? '')] ?? null);
        $parts = ams_split_legacy_asset_category($legacyValue);
        $asset['categoryId'] = ams_find_reference_id($categoryMap, $parts['category']);
        if (ams_clean_string($asset['equipment'] ?? null, 255) === null && $parts['equipment'] !== null) {
            $asset['equipment'] = $parts['equipment'];
        }
    }
    unset($asset);

    foreach (($state['ecri'] ?? []) as &$item) {
        if (!is_array($item)) {
            continue;
        }
        $assetClass = ams_clean_string($item['assetClass'] ?? null, 255)
            ?? ($cachedCategoryNames[(string) ($item['categoryId'] ?? '')] ?? null);
        $item['categoryId'] = ams_find_reference_id($categoryMap, $assetClass);
    }
    unset($item);

    $state['categories'] = $categories;
    return $state;
}

function ams_append_manufacturers(array &$items, array $values): void
{
    $known = ams_reference_map($items);
    $next = 0;
    foreach ($items as $item) {
        $next = max($next, (int) ($item['manufacturerNumber'] ?? 0));
    }
    foreach ($values as $value) {
        $name = ams_clean_string($value, 255);
        if ($name === null || isset($known[ams_normalize_name($name)])) {
            continue;
        }
        $next++;
        $id = 'manufacturer-' . $next;
        $items[] = ['id' => $id, 'manufacturerNumber' => $next, 'name' => $name, 'active' => true];
        $known[ams_normalize_name($name)] = $id;
    }
}

function ams_append_suppliers(array &$items, array $values): void
{
    $known = ams_reference_map($items);
    $next = 0;
    foreach ($items as $item) {
        $next = max($next, (int) ($item['keyId'] ?? 0));
    }
    foreach ($values as $value) {
        $name = ams_clean_string($value, 255);
        if ($name === null || isset($known[ams_normalize_name($name)])) {
            continue;
        }
        $next++;
        $id = 'supplier-' . $next;
        $items[] = [
            'id' => $id,
            'keyId' => $next,
            'supplierId' => null,
            'name' => $name,
            'address' => null,
            'phone' => null,
            'email' => null,
            'active' => true,
        ];
        $known[ams_normalize_name($name)] = $id;
    }
}

function ams_append_departments(array &$items, array $values): void
{
    $known = ams_reference_map($items);
    $next = 0;
    foreach ($items as $item) {
        $next = max($next, (int) ($item['keyId'] ?? 0));
    }
    foreach ($values as $value) {
        $name = ams_clean_string($value, 255);
        if ($name === null || isset($known[ams_normalize_name($name)])) {
            continue;
        }
        $next++;
        $id = 'department-' . $next;
        $items[] = [
            'id' => $id,
            'keyId' => $next,
            'code' => null,
            'warehouseCode' => null,
            'name' => $name,
            'active' => true,
        ];
        $known[ams_normalize_name($name)] = $id;
    }
}

function ams_find_reference_id(array $map, mixed $name): ?string
{
    $key = ams_normalize_name($name === null ? null : (string) $name);
    return $key !== '' ? ($map[$key] ?? null) : null;
}

function ams_frequency_key(?string $value): ?string
{
    $normalized = ams_normalize_name($value);
    return match (true) {
        $normalized === '' => null,
        str_contains($normalized, 'month') && !str_contains($normalized, '3') && !str_contains($normalized, 'three') => 'monthly',
        str_contains($normalized, 'quarter') => 'quarterly',
        str_contains($normalized, 'trice') || str_contains($normalized, 'three') || str_contains($normalized, '4 month') => 'trice-yearly',
        str_contains($normalized, 'semi') || str_contains($normalized, 'twice') || str_contains($normalized, '6 month') => 'twice-yearly',
        default => $normalized,
    };
}

function ams_nullable_number(mixed $value): int|float|null
{
    if ($value === null || $value === '') {
        return null;
    }
    return is_numeric($value) ? (str_contains((string) $value, '.') ? (float) $value : (int) $value) : null;
}


function ams_encode_state_payload(array $state): string
{
    $json = json_encode(
        $state,
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR
    );
    if (function_exists('gzencode') && strlen($json) >= 262144) {
        $compressed = gzencode($json, 6);
        if (is_string($compressed) && strlen($compressed) < strlen($json)) {
            return 'gz:' . base64_encode($compressed);
        }
    }
    return $json;
}

function ams_decode_state_payload(mixed $payload): ?array
{
    if (!is_string($payload) || trim($payload) === '') {
        return null;
    }
    $json = $payload;
    if (str_starts_with($payload, 'gz:')) {
        $binary = base64_decode(substr($payload, 3), true);
        $decoded = is_string($binary) && function_exists('gzdecode') ? gzdecode($binary) : false;
        if (!is_string($decoded)) {
            return null;
        }
        $json = $decoded;
    }
    $state = json_decode($json, true);
    return is_array($state) ? $state : null;
}

function ams_load_state(): array
{
    $db = ams_db();
    $result = $db->query('SELECT state_json FROM ams_app_state WHERE id = 1 LIMIT 1');
    $row = $result->fetch();
    if ($row && is_string($row['state_json']) && trim($row['state_json']) !== '') {
        $state = ams_decode_state_payload($row['state_json']);
        if (is_array($state) && (int) ($state['version'] ?? 0) === 1) {
            $state = ams_reconcile_authoritative_categories($state, $db);
            $state['notifications'] = ams_load_notifications($db);
            $state['audits'] = ams_build_audits($db, ams_reference_map($state['departments']));
            return ams_refresh_document_metadata($state, $db);
        }
    }

    return ams_build_state_from_legacy($db);
}

function ams_user_record(array $row): array
{
    $permissions = json_decode((string) ($row['permissions_json'] ?? '[]'), true);
    return [
        'id' => (string) $row['id'],
        'name' => (string) $row['name'],
        'username' => (string) $row['username'],
        'email' => $row['email'] ?? null,
        'role' => $row['role_name'] ?? null,
        'departmentId' => $row['department_id'] ?? null,
        'active' => (bool) $row['active'],
        'permissions' => is_array($permissions) ? $permissions : [],
        'password' => '',
        'initials' => $row['initials'] ?? null,
        'createdAt' => ams_sql_datetime($row['created_at'] ?? null),
        'updatedAt' => ams_sql_datetime($row['updated_at'] ?? null),
    ];
}

function ams_build_state_from_legacy(PDO $db): array
{
    $statusColumns = ams_table_columns($db, 'status_list');
    $providerColumns = ams_table_columns($db, 'provider_list');
    $riskColumns = ams_table_columns($db, 'risk_list');

    $statuses = ams_reference_collection(
        ams_fetch_all($db, 'SELECT * FROM status_list ORDER BY status_name'),
        'status_name',
        'status',
        isset($statusColumns['id']) ? 'id' : null,
        isset($statusColumns['active']) ? 'active' : null
    );
    $categories = ams_authoritative_categories($db);
    $providers = ams_reference_collection(
        ams_fetch_all($db, 'SELECT * FROM provider_list ORDER BY provider_name'),
        'provider_name',
        'provider',
        isset($providerColumns['id']) ? 'id' : null,
        isset($providerColumns['active']) ? 'active' : null
    );
    $riskCodes = ams_reference_collection(
        ams_fetch_all($db, 'SELECT * FROM risk_list ORDER BY risk_name'),
        'risk_name',
        'risk',
        isset($riskColumns['id']) ? 'id' : null,
        isset($riskColumns['active']) ? 'active' : null
    );

    $manufacturers = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM manufacturers ORDER BY name') as $row) {
        $manufacturers[] = [
            'id' => 'manufacturer-' . (string) $row['id'],
            'manufacturerNumber' => (int) $row['id'],
            'name' => ams_clean_string($row['name'] ?? null, 255),
            'active' => !in_array(ams_normalize_name($row['man_status'] ?? 'Active'), ['inactive', 'disabled', '0'], true),
        ];
    }

    $suppliers = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM suppliers ORDER BY supplier_name') as $row) {
        $suppliers[] = [
            'id' => 'supplier-' . (string) $row['key_id'],
            'keyId' => (int) $row['key_id'],
            'supplierId' => ams_clean_string($row['supplier_id'] ?? null, 64),
            'name' => ams_clean_string($row['supplier_name'] ?? null, 255),
            'address' => ams_clean_string($row['supplier_address'] ?? null, 1000),
            'phone' => ams_clean_string($row['contact_number'] ?? null, 100),
            'email' => ams_clean_string($row['email_add'] ?? null, 255),
            'active' => array_key_exists('active', $row) ? (bool) $row['active'] : true,
        ];
    }

    $departments = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM dept_list ORDER BY department') as $row) {
        $departments[] = [
            'id' => 'department-' . (string) $row['key_id'],
            'keyId' => (int) $row['key_id'],
            'code' => ams_clean_string($row['deptcode'] ?? null, 64),
            'warehouseCode' => ams_clean_string($row['warecode'] ?? null, 64),
            'name' => ams_clean_string($row['department'] ?? null, 255),
            'active' => array_key_exists('active', $row) ? (bool) $row['active'] : true,
        ];
    }

    // Preserve every real legacy value even when the supplied lookup tables are incomplete.
    ams_append_simple_references($statuses, ams_distinct_values($db, [
        ['asset_info', 'a_status'],
        ['rental_info', 'rental_status'],
        ['tieup_info', 'tieup_status'],
    ]), 'status');
    ams_append_simple_references($providers, ams_distinct_values($db, [['asset_info', 'pms_provider']]), 'provider');
    ams_append_simple_references($riskCodes, ams_distinct_values($db, [['asset_info', 'risk_code']]), 'risk');
    ams_append_manufacturers($manufacturers, ams_distinct_values($db, [['asset_info', 'a_manufacturer']]));
    ams_append_suppliers($suppliers, ams_distinct_values($db, [
        ['asset_info', 'a_supplier'],
        ['rental_info', 'supplier'],
        ['tieup_info', 'supplier'],
    ]));
    ams_append_departments($departments, ams_distinct_values($db, [
        ['asset_info', 'department'],
        ['rental_info', 'department'],
        ['tieup_info', 'department'],
    ]));

    $categoryMap = ams_reference_map($categories);
    $statusMap = ams_reference_map($statuses);
    $providerMap = ams_reference_map($providers);
    $riskMap = ams_reference_map($riskCodes);
    $manufacturerMap = ams_reference_map($manufacturers);
    $supplierMap = ams_reference_map($suppliers);
    $departmentMap = ams_reference_map($departments);

    $ecri = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM ecri_list ORDER BY ecri_code') as $position => $row) {
        $ecri[] = [
            'id' => 'ecri-' . ($position + 1),
            'code' => ams_clean_string($row['ecri_code'] ?? null, 64),
            'name' => ams_clean_string($row['asset_category'] ?? null, 255),
            'assetClass' => ams_clean_string($row['asset_class'] ?? null, 255),
            'categoryId' => ams_find_reference_id($categoryMap, $row['asset_class'] ?? null),
            'active' => array_key_exists('active', $row) ? (bool) $row['active'] : true,
        ];
    }

    $assets = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM asset_info ORDER BY asset_id') as $row) {
        $assetId = (string) ($row['asset_id'] ?? '');
        if ($assetId === '') {
            continue;
        }
        $legacyCategory = ams_split_legacy_asset_category($row['asset_category'] ?? null);
        $equipmentName = ams_clean_string($row['equipment_name'] ?? null, 255)
            ?? ams_clean_string($row['ecri_code'] ?? null, 255)
            ?? $legacyCategory['equipment'];
        $assets[] = [
            'id' => $assetId,
            'assetId' => $assetId,
            'bizboxCode' => ams_clean_string($row['bizbox_code'] ?? null, 64),
            'custodian' => ams_clean_string($row['asset_custodian'] ?? null, 150),
            'equipment' => $equipmentName,
            'model' => ams_clean_string($row['asset_model'] ?? null, 150),
            'serial' => ams_clean_string($row['serial_number'] ?? null, 100),
            'categoryId' => ams_find_reference_id($categoryMap, $legacyCategory['category']),
            'statusId' => ams_find_reference_id($statusMap, $row['a_status'] ?? null),
            'departmentId' => ams_find_reference_id($departmentMap, $row['department'] ?? null),
            'supplierId' => ams_find_reference_id($supplierMap, $row['a_supplier'] ?? null),
            'providerId' => ams_find_reference_id($providerMap, $row['pms_provider'] ?? null),
            'riskCodeId' => ams_find_reference_id($riskMap, $row['risk_code'] ?? null),
            'manufacturerId' => ams_find_reference_id($manufacturerMap, $row['a_manufacturer'] ?? null),
            'ecriCode' => ams_clean_string($row['ecri_code'] ?? null, 150),
            'value' => ams_nullable_number($row['purchase_price'] ?? null),
            'pmsFrequency' => ams_frequency_key($row['p_frequency'] ?? null),
            'pFrequency' => ams_clean_string($row['p_frequency'] ?? null, 50),
            'lastPms' => ams_legacy_date($row['last_pms'] ?? null),
            'nextPms' => ams_legacy_date($row['next_pms'] ?? null) ?? ams_legacy_date($row['pms_date'] ?? null),
            'purchaseDate' => ams_legacy_date($row['purchase_date'] ?? null),
            'endOfWarranty' => ams_legacy_date($row['end_of_warranty'] ?? null) ?? ams_legacy_date($row['warranty'] ?? null),
            'expectedLifeMonths' => ams_nullable_number($row['expected_life_months'] ?? ($row['expected_life'] ?? null)),
            'ownerCategory' => ams_clean_string($row['owner_category'] ?? null, 100),
            'location' => ams_clean_string($row['a_location'] ?? null, 255),
            'isDeleted' => (int) ($row['is_deleted'] ?? 0),
            'createdAt' => ams_sql_datetime($row['created_at'] ?? null),
            'updatedAt' => ams_sql_datetime($row['updated_at'] ?? null),
            'active' => !in_array(ams_normalize_name($row['a_status'] ?? ''), ['disposed', 'deleted'], true),
        ];
    }

    $rental = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM rental_info ORDER BY rental_date DESC, serial_number') as $row) {
        $recordId = ams_clean_string($row['record_id'] ?? null, 64)
            ?? 'rental-' . substr(hash('sha256', (string) ($row['serial_number'] ?? '') . '|' . (string) ($row['rental_date'] ?? '')), 0, 16);
        $rental[] = [
            'id' => $recordId,
            'type' => 'rental',
            'equipment' => ams_clean_string($row['equipment'] ?? null, 255),
            'model' => ams_clean_string($row['model'] ?? null, 150),
            'serial' => ams_clean_string($row['serial_number'] ?? null, 100),
            'departmentId' => ams_find_reference_id($departmentMap, $row['department'] ?? null),
            'supplierId' => ams_find_reference_id($supplierMap, $row['supplier'] ?? null),
            'statusId' => ams_find_reference_id($statusMap, $row['rental_status'] ?? null),
            'startDate' => ams_legacy_date($row['rental_date'] ?? null),
            'endDate' => ams_legacy_date($row['end_date'] ?? null) ?? ams_legacy_date($row['pulled_out_date'] ?? null),
            'contact' => ams_clean_string($row['contact'] ?? null, 100),
            'remarks' => ams_clean_string($row['rental_remarks'] ?? null, 5000),
            'isDeleted' => (int) ($row['is_deleted'] ?? 0),
            'createdAt' => ams_sql_datetime($row['created_at'] ?? null),
            'updatedAt' => ams_sql_datetime($row['updated_at'] ?? null),
        ];
    }

    $tieups = [];
    foreach (ams_fetch_all($db, 'SELECT * FROM tieup_info ORDER BY tieup_date DESC, serial_number') as $row) {
        $recordId = ams_clean_string($row['record_id'] ?? null, 64)
            ?? 'tieups-' . substr(hash('sha256', (string) ($row['serial_number'] ?? '') . '|' . (string) ($row['tieup_date'] ?? '')), 0, 16);
        $tieups[] = [
            'id' => $recordId,
            'type' => 'tieups',
            'equipment' => ams_clean_string($row['equipment'] ?? null, 255),
            'model' => ams_clean_string($row['model'] ?? null, 150),
            'serial' => ams_clean_string($row['serial_number'] ?? null, 100),
            'departmentId' => ams_find_reference_id($departmentMap, $row['department'] ?? null),
            'supplierId' => ams_find_reference_id($supplierMap, $row['supplier'] ?? null),
            'statusId' => ams_find_reference_id($statusMap, $row['tieup_status'] ?? null),
            'startDate' => ams_legacy_date($row['tieup_date'] ?? null),
            'endDate' => ams_legacy_date($row['end_date'] ?? null),
            'contact' => ams_clean_string($row['contact'] ?? null, 100),
            'remarks' => ams_clean_string($row['remarks'] ?? null, 5000),
            'isDeleted' => (int) ($row['is_deleted'] ?? 0),
            'createdAt' => ams_sql_datetime($row['created_at'] ?? null),
            'updatedAt' => ams_sql_datetime($row['updated_at'] ?? null),
        ];
    }

    $users = [];
    if (ams_table_exists($db, 'ams_users')) {
        foreach (ams_fetch_all($db, 'SELECT * FROM ams_users ORDER BY name') as $row) {
            $users[] = ams_user_record($row);
        }
    }

    $audits = ams_build_audits($db, $departmentMap);
    $documents = ams_document_metadata($db);
    $notifications = ams_load_notifications($db);

    return [
        'version' => 1,
        'demoDatasetVersion' => 'legacy-sql-' . date('Ymd'),
        'userRightsVersion' => 'server-rights-v1',
        'schemaVersion' => 'AMS_v3.00',
        'assetIdSequences' => ['B' => 0, 'E' => 0, 'I' => 0],
        'manufacturerIdSequence' => count($manufacturers),
        'departmentKeyIdSequence' => count($departments),
        'supplierKeyIdSequence' => count($suppliers),
        'assets' => $assets,
        'rental' => $rental,
        'tieups' => $tieups,
        'statuses' => $statuses,
        'categories' => $categories,
        'providers' => $providers,
        'riskCodes' => $riskCodes,
        'manufacturers' => $manufacturers,
        'suppliers' => $suppliers,
        'departments' => $departments,
        'ecri' => $ecri,
        'documents' => $documents,
        'users' => $users,
        'notifications' => $notifications,
        'audits' => $audits,
    ];
}

function ams_load_notifications(PDO $db): array
{
    return ams_table_exists($db, 'ams_notifications')
        ? array_map(static function (array $row): array {
            return [
                'id' => (string) $row['id'],
                'title' => $row['title'],
                'message' => $row['message'],
                'read' => (bool) $row['is_read'],
                'createdAt' => $row['created_at'],
                'route' => $row['route_name'],
                'type' => 'warning',
            ];
        }, ams_fetch_all($db, "SELECT * FROM ams_notifications WHERE id LIKE 'pms-%' ORDER BY created_at DESC LIMIT 200"))
        : [];

}

function ams_build_audits(PDO $db, array $departmentMap): array
{
    $audits = [];
    if (ams_table_exists($db, 'audit_logs')) {
        foreach (ams_fetch_all($db, 'SELECT * FROM audit_logs ORDER BY log_timestamp DESC LIMIT 500') as $row) {
            $audits[] = [
                'id' => (string) $row['id'],
                'timestamp' => $row['log_timestamp'],
                'action' => $row['action_name'],
                'module' => $row['module_name'],
                'description' => $row['description'],
                'entityId' => $row['entity_id'],
                'assetId' => $row['asset_id'],
                'noteComment' => $row['note_comment'] ?? $row['description'],
                'eventType' => $row['event_type'],
                'auditSource' => $row['audit_source'],
                'userId' => $row['user_id'],
                'user' => $row['user_name'],
                'username' => $row['username'],
                'departmentId' => $row['department_id'],
                'department' => $row['department_name'],
                'serviceDate' => $row['service_date'],
                'serviceType' => $row['service_type'],
                'biomedRef' => $row['biomed_ref'],
                'documentRef' => $row['document_ref'],
                'laborCost' => ams_nullable_number($row['labor_cost'] ?? null),
                'partCost' => ams_nullable_number($row['part_cost'] ?? null),
            ];
        }
    }
    $position = 0;
    if (ams_table_exists($db, 'asset_history')) {
        foreach (ams_fetch_all($db, 'SELECT * FROM asset_history ORDER BY post_date DESC LIMIT 500') as $row) {
            $position++;
            $audits[] = [
                'id' => 'legacy-asset-history-' . $position,
                'timestamp' => $row['post_date'],
                'action' => $row['service_type'] ?: 'UPDATED',
                'module' => 'Asset History',
                'description' => $row['asset_note'] ?: 'Asset history entry',
                'entityId' => $row['asset_id'],
                'assetId' => $row['asset_id'],
                'noteComment' => $row['asset_note'],
                'eventType' => $row['service_type'],
                'auditSource' => 'asset-history',
                'userId' => null,
                'user' => $row['username'],
                'username' => $row['username'],
                'departmentId' => ams_find_reference_id($departmentMap, $row['department'] ?? null),
                'department' => $row['department'],
                'serviceDate' => $row['service_date'],
                'serviceType' => $row['service_type'],
                'biomedRef' => $row['biomed_ref'],
                'documentRef' => $row['document_ref'],
                'laborCost' => ams_nullable_number($row['labor_cost'] ?? null),
                'partCost' => ams_nullable_number($row['part_cost'] ?? null),
            ];
        }
    }

    foreach ([['rental_history', 'Rental History', 'rental-history'], ['tieup_history', 'Tie-up History', 'tieup-history']] as [$table, $module, $source]) {
        if (!ams_table_exists($db, $table)) {
            continue;
        }
        foreach (ams_fetch_all($db, "SELECT * FROM {$table} ORDER BY post_date DESC LIMIT 250") as $row) {
            $position++;
            $audits[] = [
                'id' => 'legacy-' . $source . '-' . $position,
                'timestamp' => $row['post_date'],
                'action' => $row['service_type'] ?: 'UPDATED',
                'module' => $module,
                'description' => $row['particulars'] ?: $module . ' entry',
                'entityId' => $row['serial_number'],
                'assetId' => null,
                'noteComment' => $row['particulars'],
                'eventType' => $row['service_type'],
                'auditSource' => $source,
                'userId' => null,
                'user' => $row['username'],
                'username' => $row['username'],
                'departmentId' => ams_find_reference_id($departmentMap, $row['department'] ?? null),
                'department' => $row['department'],
                'serviceDate' => $row['service_date'],
                'serviceType' => $row['service_type'],
                'biomedRef' => $row['report_number'],
                'documentRef' => null,
            ];
        }
    }

    usort($audits, static fn(array $a, array $b): int => strtotime((string) ($b['timestamp'] ?? '')) <=> strtotime((string) ($a['timestamp'] ?? '')));
    return array_slice($audits, 0, 500);
}

function ams_document_metadata(PDO $db): array
{
    if (!ams_table_exists($db, 'ams_file_blobs')) {
        return [];
    }
    $items = [];
    foreach (ams_fetch_all($db, 'SELECT document_id, asset_id, original_name, mime_type, size_bytes, storage_category, storage_record_folder, storage_path, uploaded_at FROM ams_file_blobs ORDER BY uploaded_at DESC') as $row) {
        $items[] = [
            'id' => (string) $row['document_id'],
            'assetId' => $row['asset_id'],
            'name' => $row['original_name'],
            'type' => $row['mime_type'],
            'size' => (int) $row['size_bytes'],
            'uploadedAt' => $row['uploaded_at'],
            'storageCategory' => $row['storage_category'],
            'storageRecordFolder' => $row['storage_record_folder'],
            'storedFileName' => $row['original_name'],
            'storagePath' => $row['storage_path'] ?: 'MySQL document storage',
        ];
    }
    return $items;
}

function ams_refresh_document_metadata(array $state, PDO $db): array
{
    $state['documents'] = ams_document_metadata($db);
    if (isset($state['users']) && is_array($state['users'])) {
        foreach ($state['users'] as &$user) {
            if (is_array($user)) {
                $user['password'] = '';
            }
        }
        unset($user);
    }
    return $state;
}

function ams_validate_state(array $state): void
{
    $required = ['assets', 'rental', 'tieups', 'statuses', 'categories', 'providers', 'riskCodes', 'manufacturers', 'suppliers', 'departments', 'ecri', 'documents', 'users', 'notifications', 'audits'];
    if ((int) ($state['version'] ?? 0) !== 1) {
        throw new InvalidArgumentException('Unsupported AMS state version.');
    }
    foreach ($required as $collection) {
        if (!isset($state[$collection]) || !is_array($state[$collection])) {
            throw new InvalidArgumentException("Missing or invalid collection: {$collection}");
        }
    }
    $primaryAdministrator = array_values(array_filter(
        $state['users'],
        static fn(mixed $user): bool => is_array($user) && (string) ($user['id'] ?? '') === 'user-admin'
    ));
    if (count($primaryAdministrator) !== 1 || !ams_bool($primaryAdministrator[0]['active'] ?? false)
        || !ams_is_administrator($primaryAdministrator[0])) {
        throw new InvalidArgumentException('The primary administrator account must remain active with the System Administrator role.');
    }
}

function ams_store_state_json(PDO $db, array $state, bool $setBaseline = false): void
{
    $json = ams_encode_state_payload($state);
    if ($setBaseline) {
        $stmt = $db->prepare('INSERT INTO ams_app_state (id, state_json, baseline_json, updated_at) VALUES (1, ?, ?, NOW()) ON DUPLICATE KEY UPDATE state_json = VALUES(state_json), baseline_json = COALESCE(baseline_json, VALUES(baseline_json)), updated_at = NOW()');
        ams_bind($stmt, 'ss', $json, $json);
    } else {
        $stmt = $db->prepare('INSERT INTO ams_app_state (id, state_json, updated_at) VALUES (1, ?, NOW()) ON DUPLICATE KEY UPDATE state_json = VALUES(state_json), updated_at = NOW()');
        ams_bind($stmt, 's', $json);
    }
    $stmt->execute();
}

function ams_try_store_state_json(PDO $db, array $state, bool $setBaseline = false): bool
{
    try {
        ams_store_state_json($db, $state, $setBaseline);
        return true;
    } catch (Throwable $exception) {
        // The normalized legacy tables remain authoritative. A large optional JSON cache
        // must never prevent the application from loading or saving on default XAMPP limits.
        error_log('AMS state cache skipped: ' . $exception->getMessage());
        try {
            $db->query("UPDATE ams_app_state SET state_json = '' WHERE id = 1");
        } catch (Throwable $clearException) {
            error_log('AMS stale state cache could not be cleared: ' . $clearException->getMessage());
        }
        return false;
    }
}

function ams_name_by_id(array $items, mixed $id): ?string
{
    foreach ($items as $item) {
        if ((string) ($item['id'] ?? '') === (string) $id) {
            return ams_clean_string($item['name'] ?? null, 255);
        }
    }
    return null;
}

function ams_collection_hash(mixed $value): string
{
    return hash('sha256', json_encode(
        is_array($value) ? $value : [],
        JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
    ) ?: '[]');
}

function ams_collection_changed(array $current, array $state, string $collection): bool
{
    return !hash_equals(
        ams_collection_hash($current[$collection] ?? []),
        ams_collection_hash($state[$collection] ?? [])
    );
}

function ams_record_key(string $collection, array $item): ?string
{
    $value = $collection === 'assets'
        ? ($item['assetId'] ?? $item['id'] ?? null)
        : ($item['id'] ?? null);
    $key = ams_clean_string($value, 100);
    return $key === null ? null : $key;
}

function ams_changed_records(string $collection, array $before, array $after): array
{
    $beforeMap = [];
    foreach ($before as $item) {
        if (!is_array($item)) {
            continue;
        }
        $key = ams_record_key($collection, $item);
        if ($key !== null) {
            $beforeMap[$key] = ams_collection_hash($item);
        }
    }

    $changed = [];
    foreach ($after as $item) {
        if (!is_array($item)) {
            continue;
        }
        $key = ams_record_key($collection, $item);
        if ($key === null) {
            continue;
        }
        $hash = ams_collection_hash($item);
        if (!isset($beforeMap[$key]) || !hash_equals($beforeMap[$key], $hash)) {
            $changed[] = $item;
        }
    }
    return $changed;
}

function ams_save_state(array $state, ?array $current = null, array $audits = []): array
{
    ams_validate_state($state);
    $current ??= ams_load_state();

    $referenceCollections = ['statuses', 'categories', 'providers', 'riskCodes', 'manufacturers', 'suppliers', 'departments', 'ecri'];
    $referencesChanged = false;
    foreach ($referenceCollections as $collection) {
        if (ams_collection_changed($current, $state, $collection)) {
            $referencesChanged = true;
            break;
        }
    }

    $usersChanged = ams_collection_changed($current, $state, 'users');
    $assetsChanged = ams_collection_changed($current, $state, 'assets');
    $rentalChanged = ams_collection_changed($current, $state, 'rental');
    $tieupsChanged = ams_collection_changed($current, $state, 'tieups');

    $db = ams_db();
    $db->beginTransaction();
    try {
        if ($usersChanged) {
            ams_sync_users($db, $state['users']);
        }
        if ($referencesChanged) {
            ams_sync_references($db, $state);
        }
        if ($assetsChanged || $referencesChanged) {
            $assetState = $state;
            $assetState['assets'] = $referencesChanged
                ? $state['assets']
                : ams_changed_records('assets', $current['assets'] ?? [], $state['assets']);
            ams_sync_assets($db, $assetState);
        }
        if ($rentalChanged || $tieupsChanged || $referencesChanged) {
            $agreementState = $state;
            $agreementState['rental'] = $referencesChanged
                ? $state['rental']
                : ($rentalChanged ? ams_changed_records('rental', $current['rental'] ?? [], $state['rental']) : []);
            $agreementState['tieups'] = $referencesChanged
                ? $state['tieups']
                : ($tieupsChanged ? ams_changed_records('tieups', $current['tieups'] ?? [], $state['tieups']) : []);
            ams_sync_agreements($db, $agreementState);
        }
        if ($audits) {
            ams_sync_audits($db, $audits);
            $state['audits'] = array_slice(array_merge(array_reverse($audits), $current['audits']), 0, 500);
        }
        $db->commit();
    } catch (Throwable $exception) {
        $db->rollback();
        throw $exception;
    }

    foreach ($state['users'] as &$user) {
        if (is_array($user)) {
            $user['password'] = '';
        }
    }
    unset($user);

    // Cache only after the authoritative table transaction succeeds. Large states
    // are compressed, and a failed cache write is cleared to prevent stale reloads.
    ams_try_store_state_json($db, $state);
    return $state;
}

function ams_sync_users(PDO $db, array $users): void
{
    $incomingIds = [];
    $selectPassword = $db->prepare('SELECT password_hash FROM ams_users WHERE id = ? LIMIT 1');
    $insert = $db->prepare(
        'INSERT INTO ams_users (name, username, email, role_name, department_id, active, permissions_json, password_hash, initials, id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, NOW()), NOW())'
    );
    $update = $db->prepare(
        'UPDATE ams_users SET name = ?, username = ?, email = ?, role_name = ?, department_id = ?, active = ?, permissions_json = ?, password_hash = ?, initials = ?, updated_at = NOW() WHERE id = ?'
    );
    foreach ($users as $user) {
        if (!is_array($user)) {
            continue;
        }
        $id = ams_clean_string($user['id'] ?? null, 64);
        $name = ams_clean_string($user['name'] ?? null, 150);
        $username = ams_clean_string($user['username'] ?? null, 100);
        if ($id === null || $name === null || $username === null) {
            throw new InvalidArgumentException('Every account needs an ID, name, and username.');
        }
        $incomingIds[$id] = true;
        ams_bind($selectPassword, 's', $id);
        $selectPassword->execute();
        $existing = $selectPassword->fetch();
        $plainPassword = ams_clean_string($user['password'] ?? null, 255);
        $passwordHash = $plainPassword !== null
            ? password_hash($plainPassword, PASSWORD_DEFAULT)
            : (string) ($existing['password_hash'] ?? password_hash(bin2hex(random_bytes(24)), PASSWORD_DEFAULT));
        $email = ams_clean_string($user['email'] ?? null, 255);
        $role = ams_clean_string($user['role'] ?? null, 100);
        $departmentId = ams_clean_string($user['departmentId'] ?? null, 64);
        $active = ams_bool($user['active'] ?? true);
        $permissions = json_encode(is_array($user['permissions'] ?? null) ? array_values($user['permissions']) : [], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $initials = ams_clean_string($user['initials'] ?? null, 10);
        $values = [$name, $username, $email, $role, $departmentId, $active, $permissions, $passwordHash, $initials, $id];
        if ($existing) {
            ams_bind($update, 'sssssissss', ...$values);
            $update->execute();
        } else {
            $values[] = ams_sql_datetime($user['createdAt'] ?? null);
            ams_bind($insert, 'sssssisssss', ...$values);
            $insert->execute();
        }
    }

    $delete = $db->prepare('DELETE FROM ams_users WHERE id = ? AND id <> ?');
    $primaryAdministratorId = 'user-admin';
    foreach (ams_fetch_all($db, 'SELECT id FROM ams_users') as $row) {
        $existingId = (string) ($row['id'] ?? '');
        if ($existingId === '' || isset($incomingIds[$existingId])) {
            continue;
        }
        ams_bind($delete, 'ss', $existingId, $primaryAdministratorId);
        $delete->execute();
    }
}

function ams_sync_references(PDO $db, array $state): void
{
    $simple = [
        ['statuses', 'status_list', 'status_name'],
        ['categories', 'category_list', 'category_name'],
        ['providers', 'provider_list', 'provider_name'],
        ['riskCodes', 'risk_list', 'risk_name'],
    ];
    foreach ($simple as [$collection, $table, $nameColumn]) {
        $stmt = $db->prepare("INSERT INTO {$table} ({$nameColumn}, active) VALUES (?, ?) ON DUPLICATE KEY UPDATE active = VALUES(active)");
        foreach ($state[$collection] as $item) {
            $name = ams_clean_string($item['name'] ?? null, 255);
            if ($name === null) {
                continue;
            }
            $active = ams_bool($item['active'] ?? true);
            ams_bind($stmt, 'si', $name, $active);
            $stmt->execute();
        }
    }

    $manufacturer = $db->prepare('INSERT INTO manufacturers (id, name, man_status, active) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE name = VALUES(name), man_status = VALUES(man_status), active = VALUES(active)');
    foreach ($state['manufacturers'] as $item) {
        $numericId = (int) ($item['manufacturerNumber'] ?? preg_replace('/\D+/', '', (string) ($item['id'] ?? '0')));
        $name = ams_clean_string($item['name'] ?? null, 255);
        if ($numericId < 1 || $name === null) {
            continue;
        }
        $active = ams_bool($item['active'] ?? true);
        $status = $active ? 'Active' : 'Inactive';
        ams_bind($manufacturer, 'issi', $numericId, $name, $status, $active);
        $manufacturer->execute();
    }

    $supplier = $db->prepare('INSERT INTO suppliers (key_id, supplier_id, supplier_name, supplier_address, contact_number, email_add, active) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE supplier_id = VALUES(supplier_id), supplier_name = VALUES(supplier_name), supplier_address = VALUES(supplier_address), contact_number = VALUES(contact_number), email_add = VALUES(email_add), active = VALUES(active)');
    foreach ($state['suppliers'] as $item) {
        $keyId = (int) ($item['keyId'] ?? preg_replace('/\D+/', '', (string) ($item['id'] ?? '0')));
        $supplierId = ams_clean_string($item['supplierId'] ?? null, 64);
        $name = ams_clean_string($item['name'] ?? null, 255);
        if ($keyId < 1 || $name === null) {
            continue;
        }
        $address = ams_clean_string($item['address'] ?? null, 2000);
        $phone = ams_clean_string($item['phone'] ?? null, 100);
        $email = ams_clean_string($item['email'] ?? null, 255);
        $active = ams_bool($item['active'] ?? true);
        ams_bind($supplier, 'isssssi', $keyId, $supplierId, $name, $address, $phone, $email, $active);
        $supplier->execute();
    }

    $department = $db->prepare('INSERT INTO dept_list (key_id, deptcode, warecode, department, active) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE deptcode = VALUES(deptcode), warecode = VALUES(warecode), department = VALUES(department), active = VALUES(active)');
    foreach ($state['departments'] as $item) {
        $keyId = (int) ($item['keyId'] ?? preg_replace('/\D+/', '', (string) ($item['id'] ?? '0')));
        $name = ams_clean_string($item['name'] ?? null, 255);
        if ($keyId < 1 || $name === null) {
            continue;
        }
        $code = ams_clean_string($item['code'] ?? null, 64);
        $warehouse = ams_clean_string($item['warehouseCode'] ?? null, 64);
        $active = ams_bool($item['active'] ?? true);
        ams_bind($department, 'isssi', $keyId, $code, $warehouse, $name, $active);
        $department->execute();
    }

    $ecri = $db->prepare('INSERT INTO ecri_list (ecri_code, asset_category, asset_class, active) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE asset_category = VALUES(asset_category), asset_class = VALUES(asset_class), active = VALUES(active)');
    foreach ($state['ecri'] as $item) {
        $code = ams_clean_string($item['code'] ?? null, 64);
        if ($code === null) {
            continue;
        }
        $equipmentClassification = ams_clean_string($item['name'] ?? null, 255);
        $assetClass = ams_name_by_id($state['categories'], $item['categoryId'] ?? null)
            ?? ams_clean_string($item['assetClass'] ?? null, 255);
        $active = ams_bool($item['active'] ?? true);
        ams_bind($ecri, 'sssi', $code, $equipmentClassification, $assetClass, $active);
        $ecri->execute();
    }
}

function ams_sync_assets(PDO $db, array $state): void
{
    $stmt = $db->prepare(
        'INSERT INTO asset_info (asset_id, bizbox_code, equipment_name, asset_category, ecri_code, a_manufacturer, serial_number, department, a_location, a_supplier, purchase_date, expected_life, expected_life_months, warranty, end_of_warranty, risk_code, p_frequency, last_pms, next_pms, pms_date, purchase_price, asset_model, a_status, owner_category, pms_provider, asset_custodian, is_deleted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE bizbox_code = VALUES(bizbox_code), equipment_name = VALUES(equipment_name), asset_category = VALUES(asset_category), ecri_code = VALUES(ecri_code), a_manufacturer = VALUES(a_manufacturer), serial_number = VALUES(serial_number), department = VALUES(department), a_location = VALUES(a_location), a_supplier = VALUES(a_supplier), purchase_date = VALUES(purchase_date), expected_life = VALUES(expected_life), expected_life_months = VALUES(expected_life_months), warranty = VALUES(warranty), end_of_warranty = VALUES(end_of_warranty), risk_code = VALUES(risk_code), p_frequency = VALUES(p_frequency), last_pms = VALUES(last_pms), next_pms = VALUES(next_pms), pms_date = VALUES(pms_date), purchase_price = VALUES(purchase_price), asset_model = VALUES(asset_model), a_status = VALUES(a_status), owner_category = VALUES(owner_category), pms_provider = VALUES(pms_provider), asset_custodian = VALUES(asset_custodian), is_deleted = VALUES(is_deleted), updated_at = VALUES(updated_at)'
    );
    foreach ($state['assets'] as $item) {
        $assetId = ams_clean_string($item['assetId'] ?? $item['id'] ?? null, 64);
        if ($assetId === null) {
            continue;
        }
        $bizbox = ams_clean_string($item['bizboxCode'] ?? null, 64);
        $equipment = ams_clean_string($item['equipment'] ?? null, 255);
        $category = ams_name_by_id($state['categories'], $item['categoryId'] ?? null);
        $ecri = ams_clean_string($item['ecriCode'] ?? null, 64);
        $manufacturer = ams_name_by_id($state['manufacturers'], $item['manufacturerId'] ?? null);
        $serial = ams_clean_string($item['serial'] ?? null, 100);
        $department = ams_name_by_id($state['departments'], $item['departmentId'] ?? null);
        $location = ams_clean_string($item['location'] ?? null, 255);
        $supplier = ams_name_by_id($state['suppliers'], $item['supplierId'] ?? null);
        $purchaseDate = ams_legacy_date($item['purchaseDate'] ?? null);
        $expectedLife = isset($item['expectedLifeMonths']) && $item['expectedLifeMonths'] !== null ? (string) $item['expectedLifeMonths'] : null;
        $expectedLifeMonths = ($item['expectedLifeMonths'] ?? null) === null ? null : (int) $item['expectedLifeMonths'];
        $warranty = null;
        $endWarranty = ams_legacy_date($item['endOfWarranty'] ?? null);
        $risk = ams_name_by_id($state['riskCodes'], $item['riskCodeId'] ?? null);
        $frequency = ams_clean_string($item['pFrequency'] ?? $item['pmsFrequency'] ?? null, 50);
        $lastPms = ams_legacy_date($item['lastPms'] ?? null);
        $nextPms = ams_legacy_date($item['nextPms'] ?? null);
        $pmsDate = $nextPms;
        $value = ($item['value'] ?? null) === null || $item['value'] === '' ? null : (float) $item['value'];
        $model = ams_clean_string($item['model'] ?? null, 150);
        $status = ams_name_by_id($state['statuses'], $item['statusId'] ?? null);
        $owner = ams_clean_string($item['ownerCategory'] ?? null, 100);
        $provider = ams_name_by_id($state['providers'], $item['providerId'] ?? null);
        $custodian = ams_clean_string($item['custodian'] ?? null, 150);
        $deleted = (int) ($item['isDeleted'] ?? 0);
        $created = ams_sql_datetime($item['createdAt'] ?? null);
        $updated = ams_sql_datetime($item['updatedAt'] ?? null);
        ams_bind(
            $stmt,
            'ssssssssssssisssssssdsssssiss',
            $assetId,
            $bizbox,
            $equipment,
            $category,
            $ecri,
            $manufacturer,
            $serial,
            $department,
            $location,
            $supplier,
            $purchaseDate,
            $expectedLife,
            $expectedLifeMonths,
            $warranty,
            $endWarranty,
            $risk,
            $frequency,
            $lastPms,
            $nextPms,
            $pmsDate,
            $value,
            $model,
            $status,
            $owner,
            $provider,
            $custodian,
            $deleted,
            $created,
            $updated
        );
        $stmt->execute();
    }
}

function ams_sync_agreements(PDO $db, array $state): void
{
    $rental = $db->prepare('INSERT INTO rental_info (record_id, equipment, serial_number, model, rental_date, pulled_out_date, end_date, department, supplier, rental_status, contact, rental_remarks, is_deleted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE equipment = VALUES(equipment), serial_number = VALUES(serial_number), model = VALUES(model), rental_date = VALUES(rental_date), pulled_out_date = VALUES(pulled_out_date), end_date = VALUES(end_date), department = VALUES(department), supplier = VALUES(supplier), rental_status = VALUES(rental_status), contact = VALUES(contact), rental_remarks = VALUES(rental_remarks), is_deleted = VALUES(is_deleted), updated_at = VALUES(updated_at)');
    foreach ($state['rental'] as $item) {
        $id = ams_clean_string($item['id'] ?? null, 64);
        $serial = ams_clean_string($item['serial'] ?? null, 100);
        if ($id === null || $serial === null) {
            continue;
        }
        $equipment = ams_clean_string($item['equipment'] ?? null, 255);
        $model = ams_clean_string($item['model'] ?? null, 150);
        $start = ams_legacy_date($item['startDate'] ?? null);
        $end = ams_legacy_date($item['endDate'] ?? null);
        $pulled = $end;
        $department = ams_name_by_id($state['departments'], $item['departmentId'] ?? null);
        $supplier = ams_name_by_id($state['suppliers'], $item['supplierId'] ?? null);
        $status = ams_name_by_id($state['statuses'], $item['statusId'] ?? null);
        $contact = ams_clean_string($item['contact'] ?? null, 100);
        $remarks = ams_clean_string($item['remarks'] ?? null, 5000);
        $deleted = (int) ($item['isDeleted'] ?? 0);
        $created = ams_sql_datetime($item['createdAt'] ?? null);
        $updated = ams_sql_datetime($item['updatedAt'] ?? null);
        ams_bind($rental, 'ssssssssssssiss', $id, $equipment, $serial, $model, $start, $pulled, $end, $department, $supplier, $status, $contact, $remarks, $deleted, $created, $updated);
        $rental->execute();
    }

    $tieup = $db->prepare('INSERT INTO tieup_info (record_id, equipment, serial_number, model, tieup_date, end_date, department, supplier, tieup_status, contact, remarks, is_deleted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE equipment = VALUES(equipment), model = VALUES(model), tieup_date = VALUES(tieup_date), end_date = VALUES(end_date), department = VALUES(department), supplier = VALUES(supplier), tieup_status = VALUES(tieup_status), contact = VALUES(contact), remarks = VALUES(remarks), is_deleted = VALUES(is_deleted), updated_at = VALUES(updated_at)');
    foreach ($state['tieups'] as $item) {
        $id = ams_clean_string($item['id'] ?? null, 64);
        $serial = ams_clean_string($item['serial'] ?? null, 100);
        if ($id === null || $serial === null) {
            continue;
        }
        $equipment = ams_clean_string($item['equipment'] ?? null, 255);
        $model = ams_clean_string($item['model'] ?? null, 150);
        $start = ams_legacy_date($item['startDate'] ?? null);
        $end = ams_legacy_date($item['endDate'] ?? null);
        $department = ams_name_by_id($state['departments'], $item['departmentId'] ?? null);
        $supplier = ams_name_by_id($state['suppliers'], $item['supplierId'] ?? null);
        $status = ams_name_by_id($state['statuses'], $item['statusId'] ?? null);
        $contact = ams_clean_string($item['contact'] ?? null, 100);
        $remarks = ams_clean_string($item['remarks'] ?? null, 5000);
        $deleted = (int) ($item['isDeleted'] ?? 0);
        $created = ams_sql_datetime($item['createdAt'] ?? null);
        $updated = ams_sql_datetime($item['updatedAt'] ?? null);
        ams_bind($tieup, 'sssssssssssiss', $id, $equipment, $serial, $model, $start, $end, $department, $supplier, $status, $contact, $remarks, $deleted, $created, $updated);
        $tieup->execute();
    }
}

function ams_sync_audits(PDO $db, array $audits): void
{
    if (!ams_table_exists($db, 'audit_logs')) {
        return;
    }
    $stmt = $db->prepare('INSERT INTO audit_logs (id, log_timestamp, action_name, module_name, description, entity_id, asset_id, note_comment, event_type, audit_source, user_id, user_name, username, department_id, department_name, service_date, service_type, biomed_ref, document_ref, labor_cost, part_cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    foreach ($audits as $item) {
        if (!is_array($item)) {
            continue;
        }

        // History entries belong only in their authoritative history tables.
        // The browser bootstrap cache may still contain them for immediate UI updates,
        // but they must never be copied into the general audit_logs table.
        $moduleKey = ams_lower(trim((string) ($item['module'] ?? '')));
        $sourceKey = ams_lower(trim((string) ($item['auditSource'] ?? '')));
        if (
            in_array($moduleKey, ['asset history', 'asset history entry', 'rental history', 'rental history entry', 'tie-up history', 'tie-up history entry', 'tieup history', 'tieup history entry'], true)
            || in_array($sourceKey, ['asset-history', 'asset_history', 'rental-history', 'rental_history', 'tieup-history', 'tieup_history', 'tie-up-history', 'tie_up_history'], true)
        ) {
            continue;
        }

        $id = ams_clean_string($item['id'] ?? null, 64) ?? ('audit-' . bin2hex(random_bytes(10)));
        $timestamp = ams_sql_datetime($item['timestamp'] ?? null) ?? date('Y-m-d H:i:s');
        $action = ams_clean_string($item['action'] ?? null, 50);
        $module = ams_clean_string($item['module'] ?? null, 100);
        $description = ams_clean_string($item['description'] ?? null, 5000);
        $entity = ams_clean_string($item['entityId'] ?? null, 100);
        $asset = ams_clean_string($item['assetId'] ?? null, 64);
        $note = ams_clean_string($item['noteComment'] ?? null, 10000);
        $event = ams_clean_string($item['eventType'] ?? null, 100);
        $source = ams_clean_string($item['auditSource'] ?? null, 100);
        $userId = ams_clean_string($item['userId'] ?? null, 64);
        $userName = ams_clean_string($item['user'] ?? null, 150);
        $username = ams_clean_string($item['username'] ?? null, 100);
        $departmentId = ams_clean_string($item['departmentId'] ?? null, 64);
        $department = ams_clean_string($item['department'] ?? null, 255);
        $serviceDate = ams_legacy_date($item['serviceDate'] ?? null);
        $serviceType = ams_clean_string($item['serviceType'] ?? null, 100);
        $biomed = ams_clean_string($item['biomedRef'] ?? null, 100);
        $document = ams_clean_string($item['documentRef'] ?? null, 100);
        $labor = ($item['laborCost'] ?? null) === null || $item['laborCost'] === '' ? null : (float) $item['laborCost'];
        $part = ($item['partCost'] ?? null) === null || $item['partCost'] === '' ? null : (float) $item['partCost'];
        ams_bind($stmt, 'sssssssssssssssssssdd', $id, $timestamp, $action, $module, $description, $entity, $asset, $note, $event, $source, $userId, $userName, $username, $departmentId, $department, $serviceDate, $serviceType, $biomed, $document, $labor, $part);
        $stmt->execute();
    }
}

const AMS_STATE_PERMISSIONS = [
    'assets' => ['assets.manage', 'pms.manage'],
    'rental' => ['agreements.manage'],
    'tieups' => ['agreements.manage'],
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

function ams_document_departments(array $state): array
{
    $departments = [];
    foreach (['assets', 'rental', 'tieups'] as $collection) {
        foreach ($state[$collection] as $record) {
            $id = $record['id'];
            $departments[$id] = array_key_exists($id, $departments) ? null : ($record['departmentId'] ?? null);
        }
    }

    return $departments;
}

function ams_visible_state(array $state, array $user): array
{
    if (ams_is_administrator($user)) {
        return $state;
    }

    $documentDepartments = ams_has_permission('documents.manage') ? ams_document_departments($state) : [];
    $departmentRecords = static fn(array $records): array => array_values(array_filter(
        $records,
        static fn(array $record): bool => ams_in_department($user, $record['departmentId'] ?? null),
    ));
    $canViewAssets = ams_has_permission('assets.view') || ams_has_permission('assets.manage')
        || ams_has_permission('pms.manage') || ams_has_permission('reports.view') || ams_has_permission('dashboard');
    $state['assets'] = $canViewAssets ? $departmentRecords($state['assets']) : [];
    foreach (['rental', 'tieups'] as $collection) {
        $state[$collection] = ams_has_permission('agreements.manage') || ams_has_permission('reports.view') || ams_has_permission('dashboard')
            ? $departmentRecords($state[$collection]) : [];
    }
    $visibleIds = [];
    if (ams_has_permission('documents.manage')) {
        foreach (['assets', 'rental', 'tieups'] as $collection) {
            foreach ($state[$collection] as $record) {
                $visibleIds[$record['id']] = true;
            }
        }
    }
    $state['documents'] = array_values(array_filter(
        $state['documents'],
        static fn(array $record): bool => isset($visibleIds[$record['assetId'] ?? ''])
            && ams_in_department($user, $documentDepartments[$record['assetId']] ?? null),
    ));
    $state['users'] = array_values(array_filter(
        $state['users'],
        static fn(array $record): bool => $record['id'] === $user['id'],
    ));
    $state['departments'] = array_values(array_filter(
        $state['departments'],
        static fn(array $record): bool => ams_in_department($user, $record['id']),
    ));
    $assetRoutes = array_fill_keys(array_map(
        static fn(array $asset): string => 'asset-details?id=' . rawurlencode($asset['id']),
        $state['assets'],
    ), true);
    $state['notifications'] = array_values(array_filter(
        $state['notifications'],
        static fn(array $record): bool => isset($assetRoutes[$record['route'] ?? '']),
    ));
    $state['audits'] = $departmentRecords($state['audits']);
    if (!ams_has_permission('audit.view')) {
        $state['audits'] = array_values(array_map(
            static fn(array $record): array => array_intersect_key($record, array_flip([
                'id', 'assetId', 'action', 'auditSource', 'serviceType', 'serviceDate', 'timestamp',
            ])),
            array_filter($state['audits'], static fn(array $record): bool =>
                $canViewAssets && ($record['auditSource'] ?? null) === 'asset-history'),
        ));
    }

    return $state;
}

function ams_state_revisions(array $state): array
{
    return array_map('ams_collection_hash', array_intersect_key($state, AMS_STATE_PERMISSIONS));
}

function ams_record_audit(array $user, string $action, string $module, string $description, ?string $id, ?string $departmentId): array
{
    return [
        'id' => 'audit-' . bin2hex(random_bytes(10)),
        'timestamp' => now()->toIso8601String(),
        'action' => $action,
        'module' => $module,
        'description' => $description,
        'entityId' => $id,
        'departmentId' => $departmentId,
        'userId' => $user['id'],
        'user' => $user['name'],
        'username' => $user['username'],
    ];
}

function ams_state_change_audits(array $current, array $updated, array $collections, array $user): array
{
    $audits = [];
    foreach ($collections as $collection) {
        $before = array_column($current[$collection], null, 'id');
        $after = array_column($updated[$collection], null, 'id');
        foreach ($after + $before as $id => $record) {
            if (($before[$id] ?? null) === ($after[$id] ?? null)) {
                continue;
            }

            $action = !isset($after[$id]) || (ams_bool($record['isDeleted'] ?? false) && !ams_bool($before[$id]['isDeleted'] ?? false))
                ? 'DELETED' : (isset($before[$id]) ? 'UPDATED' : 'CREATED');
            $module = match ($collection) {
                'assets' => 'Asset Registry',
                'rental' => 'Rental',
                'tieups' => 'Tie-up',
                'users' => 'User and Rights',
                default => 'Database Setup',
            };
            $label = ams_clean_string($record['equipment'] ?? $record['name'] ?? $id, 255);
            $audit = ams_record_audit($user, $action, $module, ucfirst(strtolower($action)) . ' ' . $label . '.', (string) $id, $record['departmentId'] ?? $user['departmentId'] ?? null);
            if ($collection === 'assets') {
                $audit['assetId'] = (string) $id;
            }
            $audits[] = $audit;
        }
    }
    return $audits;
}
