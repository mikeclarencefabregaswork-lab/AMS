<?php

declare(strict_types=1);

namespace App\Ams;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use LogicException;

final class HospitalInventory
{
    private const DEPARTMENTS = [
        ['ER', 'Emergency Department', 'Ground Floor', 'Treatment Bay'],
        ['ICU', 'Intensive Care Unit', 'Level 3', 'Bed Space'],
        ['OR', 'Operating Room', 'Level 2', 'Theatre'],
        ['RAD', 'Diagnostic Imaging', 'Ground Floor', 'Imaging Suite'],
        ['LAB', 'Clinical Laboratory', 'Level 2', 'Work Bench'],
        ['NICU', 'Neonatal Intensive Care Unit', 'Level 4', 'Cot Bay'],
        ['WARD', 'Medical Ward', 'Level 5', 'Patient Room'],
        ['ENG', 'Facilities and Engineering', 'Service Wing', 'Electrical Room'],
        ['IT', 'Information Technology', 'Administration Wing', 'Workstation Bay'],
        ['DIAL', 'Dialysis Unit', 'Level 2', 'Dialysis Station'],
    ];

    private const SUPPLIERS = [
        ['Sierra Clinical Distribution', 'Lipa City, Batangas'],
        ['Caldera Healthcare Systems', 'Muntinlupa City'],
        ['Talisay Scientific Supply', 'Santa Rosa City, Laguna'],
        ['Southern Arc Facilities Supply', 'Tanauan City, Batangas'],
    ];

    private const STATUSES = ['In Service', 'Maintenance Due', 'Under Repair', 'Standby', 'Disposed', 'Returned'];
    private const PROVIDERS = ['Biomedical Engineering', 'Sierra Clinical Field Service', 'Caldera Technical Services', 'Facilities Engineering'];
    private const RISKS = ['High Risk', 'Moderate Risk', 'Low Risk'];

    // Name, category, model, manufacturer, ECRI classification, department, custodian prefix,
    // supplier, provider, risk, acquisition value in PHP, service life in months, quantity.
    private const CATALOG = [
        ['Multiparameter Patient Monitor', 'Patient Monitoring', 'Vigil M12', 'Asteria Clinical', '12066', 2, 'B', 1, 1, 1, 287500, 96, 6],
        ['Volumetric Infusion Pump', 'Infusion Therapy', 'FlowGuard V6', 'Solenne Medical', '13217', 2, 'B', 1, 1, 1, 119800, 84, 6],
        ['Syringe Infusion Pump', 'Infusion Therapy', 'FlowGuard S3', 'Solenne Medical', '13218', 6, 'B', 1, 1, 1, 92500, 84, 4],
        ['Transport Ventilator', 'Respiratory Care', 'AeroLink T8', 'Velaris Respiratory', '17429', 1, 'B', 2, 3, 1, 735000, 96, 3],
        ['Biphasic Defibrillator', 'Emergency Equipment', 'PulseCore D7', 'Asteria Clinical', '11132', 1, 'B', 1, 2, 1, 412000, 96, 3],
        ['Anesthesia Workstation', 'Operating Room Equipment', 'AeroSuite A9', 'Velaris Respiratory', '10004', 3, 'B', 2, 3, 1, 2450000, 120, 2],
        ['Electrosurgical Generator', 'Operating Room Equipment', 'ArcLine E4', 'Meridian Surgical', '11490', 3, 'B', 2, 3, 1, 535000, 96, 3],
        ['Portable Ultrasound System', 'Diagnostic Imaging', 'Luma P8', 'Veridian Imaging', '15168', 4, 'B', 2, 3, 2, 1485000, 108, 3],
        ['Hematology Analyzer', 'Laboratory Equipment', 'CellTrace H5', 'Cresset Diagnostics', '15192', 5, 'B', 3, 2, 2, 895000, 96, 2],
        ['Laboratory Centrifuge', 'Laboratory Equipment', 'Rotorline C24', 'Cresset Diagnostics', '11013', 5, 'B', 3, 1, 2, 146500, 84, 3],
        ['Infant Radiant Warmer', 'Neonatal Care', 'NestTherm W2', 'Solenne Medical', '12339', 6, 'B', 1, 1, 1, 365000, 96, 3],
        ['Hemodialysis System', 'Renal Care', 'RenalFlow R7', 'Sundial Renal', '11719', 10, 'B', 2, 3, 1, 1120000, 108, 4],
        ['Electric Hospital Bed', 'Ward Equipment', 'HarborCare B4', 'Meridian Surgical', '10120', 7, 'B', 1, 1, 3, 82500, 120, 6],
        ['Online Uninterruptible Power Supply', 'Power and Facilities', 'Everline U6', 'Palisade Power', null, 8, 'E', 4, 4, 2, 145000, 84, 3],
        ['Medication Room Workstation', 'Information Technology', 'Oakline W560', 'Oakline Computing', null, 9, 'I', 4, 4, 3, 46700, 60, 4],
    ];

    private const CUSTODIANS = ['B' => 'Biomedical', 'E' => 'Engineering', 'I' => 'Information Technology'];

    private const STAFF = [
        ['Mara de Vera', 'mara.devera', 'MD', 2, 'Asset Custodian', ['assets.view', 'assets.manage', 'pms.manage', 'documents.manage']],
        ['Adrian Villaseñor', 'adrian.villasenor', 'AV', 1, 'Department Manager', ['assets.view', 'agreements.manage', 'reports.view']],
        ['Katrina Abad', 'katrina.abad', 'KA', 5, 'Viewer', ['assets.view', 'reports.view']],
        ['Ramon Salcedo', 'ramon.salcedo', 'RS', 8, 'Asset Custodian', ['assets.view', 'pms.manage', 'documents.manage']],
    ];

    private const REGISTRY_ENTRY = 'registry-ams-b-0101';

    public function load(): ?array
    {
        return DB::transaction(function (): ?array {
            if (DB::table('audit_logs')->where('id', self::REGISTRY_ENTRY)->exists()) {
                return null;
            }

            $inventoryTables = [
                'asset_info', 'rental_info', 'tieup_info', 'asset_history', 'rental_history', 'tieup_history',
                'status_list', 'category_list', 'provider_list', 'risk_list', 'manufacturers', 'suppliers',
                'dept_list', 'ecri_list', 'ams_file_blobs', 'ams_notifications',
            ];
            foreach ($inventoryTables as $table) {
                if (DB::table($table)->exists()) {
                    throw new LogicException('The database already contains inventory records. Use an empty AMS database.');
                }
            }

            $today = CarbonImmutable::today();
            $this->insertReferenceData();
            $this->insertStaff($today);
            $assets = $this->insertAssets($today);
            $agreements = $this->insertAgreements($today);

            DB::table('ams_app_state')->where('id', 1)->update(['state_json' => '']);

            return $assets + $agreements;
        });
    }

    private function insertReferenceData(): void
    {
        foreach (self::DEPARTMENTS as $index => [$code, $name]) {
            DB::table('dept_list')->insert([
                'key_id' => $index + 1,
                'deptcode' => $code,
                'warecode' => sprintf('WH-%02d', $index + 1),
                'department' => $name,
            ]);
        }
        foreach (self::SUPPLIERS as $index => [$name, $address]) {
            DB::table('suppliers')->insert([
                'key_id' => $index + 1,
                'supplier_id' => sprintf('SUP-%04d', 37 + $index),
                'supplier_name' => $name,
                'supplier_address' => $address,
            ]);
        }
        $lists = [
            ['status_list', 'status_name', self::STATUSES],
            ['category_list', 'category_name', array_unique(array_column(self::CATALOG, 1))],
            ['provider_list', 'provider_name', self::PROVIDERS],
            ['risk_list', 'risk_name', self::RISKS],
        ];
        foreach ($lists as [$table, $column, $names]) {
            DB::table($table)->insert(array_values(array_map(fn ($name) => [$column => $name], $names)));
        }
        foreach (array_values(array_unique(array_column(self::CATALOG, 3))) as $index => $name) {
            DB::table('manufacturers')->insert(['id' => $index + 1, 'name' => $name]);
        }
        foreach (self::CATALOG as [$name, $category, , , $code]) {
            if ($code !== null) {
                DB::table('ecri_list')->insert(['ecri_code' => $code, 'asset_category' => $name, 'asset_class' => $category]);
            }
        }
    }

    private function insertStaff(CarbonImmutable $today): void
    {
        foreach (self::STAFF as [$name, $username, $initials, $department, $role, $permissions]) {
            DB::table('ams_users')->insert([
                'id' => 'staff-' . $username,
                'name' => $name,
                'username' => $username,
                'email' => $username . '@demo-company.example',
                'initials' => $initials,
                'department_id' => 'department-' . $department,
                'role_name' => $role,
                'permissions_json' => json_encode(['dashboard', ...$permissions], JSON_THROW_ON_ERROR),
                'password_hash' => Hash::make(bin2hex(random_bytes(24))),
                'created_at' => $today->subMonths(14)->setTime(9, 0),
                'updated_at' => $today->subMonths(14)->setTime(9, 0),
            ]);
        }
    }

    private function insertAssets(CarbonImmutable $today): array
    {
        $sequence = ['B' => 100, 'E' => 200, 'I' => 300];
        $counts = ['assets' => 0, 'service entries' => 0, 'documents' => 0];
        foreach (self::CATALOG as $line => [$name, $category, $model, $manufacturer, $ecri, $home, $prefix, $supplier, $provider, $risk, $price, $life, $quantity]) {
            for ($unit = 0; $unit < $quantity; $unit++) {
                $id = sprintf('AMS-%s-%04d', $prefix, ++$sequence[$prefix]);
                $position = ++$counts['assets'];
                $assigned = $unit === $quantity - 1 ? match ($line) { 0 => 1, 1 => 7, 3 => 2, 4 => 7, default => $home } : $home;
                [, $department, $floor, $area] = self::DEPARTMENTS[$assigned - 1];
                $purchase = $today->subMonthsNoOverflow(9 + ($line * 7 + $unit * 13) % 65)->subDays($unit * 2);
                $offset = $position % 11 === 0 ? -6 : ($position % 7 === 0 ? 4 : 24 + ($position * 13) % 92);
                $due = $today->addDays($offset);
                $interval = $risk === 1 ? 3 : 6;
                if ($interval === 3 && $due->isAfter($today->addDays(80))) {
                    $due = $today->addDays(80);
                }
                $lastService = $due->subMonthsNoOverflow($interval);
                $status = match (true) {
                    $position % 29 === 0 => 'Under Repair',
                    $position % 17 === 0 => 'Standby',
                    $offset < 0 => 'Maintenance Due',
                    default => 'In Service',
                };
                $serial = sprintf('%s-%s%02d-%05d', strtoupper(strtok($model, ' ')), $purchase->format('y'), $line + 10, 536 + $position * 37);
                DB::table('asset_info')->insert([
                    'asset_id' => $id,
                    'bizbox_code' => sprintf('DC-%s-%05d', $prefix, 8400 + $position),
                    'equipment_name' => $name, 'asset_category' => $category, 'asset_model' => $model,
                    'a_manufacturer' => $manufacturer, 'ecri_code' => $ecri, 'serial_number' => $serial,
                    'department' => $department,
                    'a_location' => $floor . ' · ' . ($status === 'Under Repair' ? 'Equipment Holding' : $area . ' ' . ($unit + 1)),
                    'a_supplier' => self::SUPPLIERS[$supplier - 1][0],
                    'purchase_date' => $purchase->toDateString(),
                    'purchase_price' => $price + ($unit % 3) * intdiv($price, 125),
                    'expected_life_months' => $life,
                    'end_of_warranty' => $purchase->addMonthsNoOverflow($risk === 1 ? 24 : 12)->toDateString(),
                    'risk_code' => self::RISKS[$risk - 1], 'p_frequency' => $interval === 3 ? 'Quarterly' : 'Twice yearly',
                    'last_pms' => $lastService->toDateString(), 'next_pms' => $due->toDateString(),
                    'pms_date' => $due->toDateString(), 'pms_provider' => self::PROVIDERS[$provider - 1],
                    'a_status' => $status, 'owner_category' => 'Hospital Owned', 'asset_custodian' => self::CUSTODIANS[$prefix],
                    'created_at' => $purchase->setTime(10, 15), 'updated_at' => $lastService->setTime(14, 20),
                ]);

                $note = match ($category) {
                    'Patient Monitoring' => 'Reviewed ECG, SpO₂ and NIBP readings against the reference simulator. Alarm limits and battery runtime were recorded before release.',
                    'Infusion Therapy' => 'Verified delivered volume and occlusion alarms. Cleaned the clamp mechanism and returned the unit to the ward equipment pool.',
                    'Respiratory Care' => 'Inspected the patient circuit, verified pressure and flow readings, and documented reserve battery runtime.',
                    'Renal Care' => 'Verified conductivity and temperature readings and logged the disinfection cycle with the dialysis coordinator.',
                    'Ward Equipment' => 'Inspected side rails, caster locks and height controls. Lubricated moving parts and returned the unit to the ward.',
                    'Diagnostic Imaging' => 'Inspected the transducer cable and connector, reviewed image uniformity, and updated the equipment service record.',
                    'Power and Facilities' => 'Inspected terminals and logged battery condition. Verified automatic transfer under load and cleared the service ticket.',
                    'Information Technology' => 'Reviewed storage health, applied approved firmware and confirmed workstation access at the assigned station.',
                    'Laboratory Equipment' => 'Completed scheduled inspection and calibration verification. Logged the results with the laboratory equipment coordinator.',
                    default => 'Completed the scheduled safety inspection and verified operating parameters. Updated the maintenance label and released the unit to the department.',
                };
                $reference = sprintf('CE-%s-%04d', $lastService->format('ym'), $position);
                $attachment = $unit === 0 && $line < 8 ? $reference . '.txt' : '';
                DB::table('asset_history')->insert([
                    'asset_id' => $id, 'asset_note' => $note,
                    'post_date' => $lastService->setTime(14, $position % 60)->toDateTimeString(),
                    'service_date' => $lastService->toDateString(), 'service_type' => 'PMS',
                    'biomed_ref' => $reference, 'document_ref' => $attachment,
                    'username' => $prefix === 'B' ? 'mara.devera' : 'ramon.salcedo',
                    'department' => $department, 'asset_custodian' => self::CUSTODIANS[$prefix],
                    'labor_cost' => 650 + $risk * 325, 'part_cost' => 0,
                ]);
                $counts['service entries']++;
                if ($attachment !== '') {
                    $this->attachServiceNote($id, $attachment, $reference, $name, $serial, $category, $department, $lastService, $note);
                    $counts['documents']++;
                }

                DB::table('audit_logs')->insert([
                    'id' => 'registry-' . strtolower($id), 'log_timestamp' => $purchase->setTime(10, 15)->toDateTimeString(),
                    'action_name' => 'CREATED', 'module_name' => 'Asset Registry',
                    'description' => "Received {$name} {$model} for {$department}. Asset label applied and receiving documents reconciled.",
                    'entity_id' => $id, 'asset_id' => $id, 'user_id' => 'staff-mara.devera',
                    'user_name' => 'Mara de Vera', 'username' => 'mara.devera',
                    'department_id' => 'department-' . $assigned, 'department_name' => $department,
                    'event_type' => 'Added', 'audit_source' => 'asset-list',
                ]);
                if ($status === 'Under Repair' || $position % 9 === 0) {
                    $repair = $status === 'Under Repair';
                    DB::table('audit_logs')->insert([
                        'id' => 'assignment-' . strtolower($id), 'log_timestamp' => $today->subDays($repair ? 2 : 5)->setTime(9, $unit),
                        'action_name' => 'UPDATED', 'module_name' => 'Asset Registry',
                        'description' => $repair
                            ? "Moved {$name} to Equipment Holding pending field service. The department coordinator was notified."
                            : "Verified the location and asset label for {$name} at {$area} " . ($unit + 1) . ' during the department inventory round.',
                        'entity_id' => $id, 'asset_id' => $id, 'user_id' => 'staff-mara.devera',
                        'user_name' => 'Mara de Vera', 'username' => 'mara.devera',
                        'department_id' => 'department-' . $assigned, 'department_name' => $department,
                        'event_type' => 'Edited', 'audit_source' => 'asset-list',
                    ]);
                }
                if ($offset <= 4 && $status !== 'Under Repair') {
                    DB::table('ams_notifications')->insert([
                        'id' => 'pms-' . strtolower($id), 'title' => $offset < 0 ? 'PMS completion missing' : 'PMS nearing due',
                        'message' => "{$id} · {$name} · {$department} · Scheduled maintenance " . $due->format('M j, Y'),
                        'route_name' => 'asset-details?id=' . $id, 'created_at' => $today->setTime(8, 0),
                    ]);
                }
            }
        }

        return $counts;
    }

    private function attachServiceNote(string $id, string $file, string $reference, string $equipment, string $serial, string $category, string $department, CarbonImmutable $serviceDate, string $note): void
    {
        $contents = "CLINICAL ENGINEERING SERVICE RECORD\n\nReference: {$reference}\nAsset: {$id}\nEquipment: {$equipment}\nSerial: {$serial}\nDepartment: {$department}\nService date: {$serviceDate->toDateString()}\n\n{$note}\n";
        DB::table('ams_file_blobs')->insert([
            'document_id' => 'document-' . strtolower($id), 'asset_id' => $id, 'original_name' => $file,
            'mime_type' => 'text/plain', 'size_bytes' => strlen($contents), 'file_data' => $contents,
            'storage_category' => $category, 'storage_record_folder' => $id,
            'storage_path' => "{$category}/{$id}/{$file}", 'uploaded_by' => 'staff-mara.devera',
            'uploaded_at' => $serviceDate->setTime(15, 0),
        ]);
    }

    private function insertAgreements(CarbonImmutable $today): array
    {
        $records = [
            ['rental', 'Portable Ultrasound System', 'Luma P8', 'LUMA-24R-0483', 1, 2, 'Inez Cordero', -42, 32, 'Short-term coverage for emergency ultrasound during scheduled replacement.'],
            ['rental', 'Transport Ventilator', 'AeroLink T8', 'AERO-25R-0294', 2, 1, 'Luis Estrada', -26, 14, 'Additional respiratory capacity during the intensive care expansion.'],
            ['rental', 'Mobile C-arm System', 'Luma C12', 'LUMA-23R-0741', 3, 2, 'Inez Cordero', -112, -23, 'Returned to the supplier after the orthopedics equipment was recommissioned.'],
            ['tieup', 'Hemodialysis System', 'RenalFlow R7', 'RENAL-26P-0845', 10, 2, 'Neil Pangan', -190, 175, 'Supplier-provided equipment under the consumables service agreement.'],
            ['tieup', 'Coagulation Analyzer', 'ClotLine C4', 'CLOT-25P-0458', 5, 3, 'Lia Navarro', -144, 221, 'Placed under the reagent supply agreement with quarterly field support.'],
            ['tieup', 'Blood Gas Analyzer', 'CellTrace G2', 'CELL-25P-0635', 2, 3, 'Lia Navarro', -92, 273, 'Point-of-care analyzer assigned to the intensive care unit.'],
        ];
        $totals = ['rentals' => 0, 'tie-ups' => 0, 'agreement entries' => 0];
        foreach ($records as $index => [$type, $equipment, $model, $serial, $dept, $supplier, $contact, $from, $until, $remarks]) {
            $rental = $type === 'rental';
            $id = sprintf('%s-%s-%03d', $type, $today->format('y'), 21 + $index);
            $department = self::DEPARTMENTS[$dept - 1][1];
            $start = $today->addDays($from);
            $end = $today->addDays($until);
            $service = $start->addDays(17 + $index);
            DB::table($type . '_info')->insert([
                'record_id' => $id, 'equipment' => $equipment, 'model' => $model, 'serial_number' => $serial,
                'department' => $department, 'supplier' => self::SUPPLIERS[$supplier - 1][0], 'contact' => $contact,
                $type . '_date' => $start->toDateString(), 'end_date' => $end->toDateString(),
                $type . '_status' => $until < 0 ? 'Returned' : 'In Service',
                $rental ? 'rental_remarks' : 'remarks' => $remarks,
                'created_at' => $start->setTime(10, 0), 'updated_at' => $service->setTime(13, 15),
                ...($rental ? ['pulled_out_date' => $until < 0 ? $end->toDateString() : null] : []),
            ]);
            DB::table($type . '_history')->insert([
                'report_number' => sprintf('%s-%s-%03d', strtoupper($type), $service->format('ym'), 80 + $index),
                'post_date' => $service->setTime(13, 15)->toDateTimeString(),
                'equipment_name' => $equipment, 'serial_number' => $serial, 'department' => $department,
                'service_date' => $service->toDateString(), 'service_type' => 'Inspection',
                'particulars' => "Reviewed the unit's condition, accessories and operating status with {$contact}. Logged the inspection and confirmed the equipment assignment.",
                'username' => 'adrian.villasenor',
            ]);
            $totals[$rental ? 'rentals' : 'tie-ups']++;
            $totals['agreement entries']++;
        }

        return $totals;
    }
}
