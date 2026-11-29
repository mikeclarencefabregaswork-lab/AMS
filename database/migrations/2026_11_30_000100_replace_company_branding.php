<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::transaction(function (): void {
            $snapshot = DB::table('ams_app_state')->where('id', 1)->lockForUpdate()->first();
            $collision = DB::table('asset_info as former')
                ->join('asset_info as current', DB::raw("CONCAT('DC-', SUBSTRING(former.bizbox_code, 6))"), '=', 'current.bizbox_code')
                ->where('former.bizbox_code', 'like', 'MMMC-%')
                ->exists();
            if ($collision) {
                throw new LogicException('An existing DC Bizbox code conflicts with a code being renamed.');
            }

            DB::table('asset_info')->where('bizbox_code', 'like', 'MMMC-%')->update([
                'bizbox_code' => DB::raw("CONCAT('DC-', SUBSTRING(bizbox_code, 6))"),
            ]);
            DB::table('ams_users')->where('email', 'like', '%@mediatrix-operations.example')->update([
                'email' => DB::raw("CONCAT(SUBSTRING_INDEX(email, '@', 1), '@demo-company.example')"),
            ]);

            $updates = [];
            foreach (['state_json', 'baseline_json'] as $column) {
                $state = ams_decode_state_payload($snapshot->{$column} ?? null);
                if ($state === null) {
                    continue;
                }

                $changed = false;
                array_walk_recursive($state, static function (mixed &$value) use (&$changed): void {
                    if (!is_string($value)) {
                        return;
                    }
                    $updated = str_ireplace(
                        ['Mary Mediatrix Medical Center', 'mediatrix-operations.example'],
                        ['Demo Company', 'demo-company.example'],
                        $value,
                    );
                    $updated = preg_replace('/\bMMMC\b/i', 'DC', $updated);
                    if ($updated !== $value) {
                        $changed = true;
                        $value = $updated;
                    }
                });

                if ($changed) {
                    $updates[$column] = ams_encode_state_payload($state);
                }
            }

            if ($updates !== []) {
                DB::table('ams_app_state')->where('id', 1)->update($updates);
            }
        });
    }

    public function down(): void
    {
        throw new LogicException('Restore a database backup to reverse the branding change.');
    }
};
