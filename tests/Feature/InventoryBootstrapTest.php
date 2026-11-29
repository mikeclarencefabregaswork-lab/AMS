<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InventoryBootstrapTest extends TestCase
{
    public function test_sign_in_mentions_hospital_access_without_showing_credentials(): void
    {
        $this->get('/')->assertOk()
            ->assertSee('Authorized staff access')
            ->assertSee('Demo Company')
            ->assertSee('images/demo-company-logo.png', false)
            ->assertDontSee('Mary Mediatrix')
            ->assertDontSee('Images/', false)
            ->assertDontSee('Frontend demonstration')
            ->assertDontSee('value="password"', false);
    }

    public function test_inventory_import_links_records_and_can_be_rerun(): void
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Configure the disposable ams_test database.');
        }
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());

        $this->assertSame(0, Artisan::call('ams:load-inventory'), Artisan::output());
        $count = DB::table('asset_info')->count();
        $this->assertGreaterThan(30, $count);
        $this->assertSame($count, DB::table('asset_info')->distinct()->count('serial_number'));

        $state = ams_load_state();
        $this->assertCount($count, $state['assets']);
        $this->assertNotEmpty($state['documents']);
        $this->assertNotEmpty($state['notifications']);
        $this->assertNotEmpty($state['rental']);
        $this->assertNotEmpty($state['tieups']);
        $this->assertContains('asset-history', array_column($state['audits'], 'auditSource'));
        $this->assertContains('rental-history', array_column($state['audits'], 'auditSource'));
        $this->assertContains('tieup-history', array_column($state['audits'], 'auditSource'));

        $id = $state['assets'][0]['assetId'];
        DB::table('asset_info')->where('asset_id', $id)->update(['a_location' => 'Clinical Engineering Workshop']);
        $this->assertSame(0, Artisan::call('ams:load-inventory'), Artisan::output());
        $this->assertDatabaseHas('asset_info', ['asset_id' => $id, 'a_location' => 'Clinical Engineering Workshop']);
        $this->assertSame($count, DB::table('asset_info')->count());
    }
    public function test_branding_migration_updates_existing_codes_and_saved_snapshots(): void
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Configure the disposable ams_test database.');
        }
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());

        DB::table('asset_info')->insert([
            ['asset_id' => 'AMS-B-0101', 'bizbox_code' => 'MMMC-B-08401'],
            ['asset_id' => 'AMS-B-0102', 'bizbox_code' => 'EXTERNAL-B-1'],
        ]);
        DB::table('ams_users')->insert([
            'id' => 'staff-mara.devera', 'name' => 'Mara de Vera', 'username' => 'mara.devera',
            'email' => 'mara.devera@mediatrix-operations.example', 'permissions_json' => '[]',
            'password_hash' => bcrypt('fictional-passphrase'),
        ]);
        $state = [
            'version' => 1,
            'assets' => [['id' => 'AMS-B-0101', 'bizboxCode' => 'MMMC-B-08401']],
            'users' => [['email' => 'mara.devera@mediatrix-operations.example']],
            'audits' => [['description' => 'Imported for Mary Mediatrix Medical Center.']],
        ];
        DB::table('ams_app_state')->insert([
            'id' => 1,
            'state_json' => ams_encode_state_payload($state),
            'baseline_json' => ams_encode_state_payload($state + ['padding' => str_repeat('a', 300000)]),
        ]);

        $migration = require database_path('migrations/2026_11_30_000100_replace_company_branding.php');
        $migration->up();
        $migration->up();

        $this->assertDatabaseHas('asset_info', ['asset_id' => 'AMS-B-0101', 'bizbox_code' => 'DC-B-08401']);
        $this->assertDatabaseHas('asset_info', ['asset_id' => 'AMS-B-0102', 'bizbox_code' => 'EXTERNAL-B-1']);
        $this->assertDatabaseHas('ams_users', ['id' => 'staff-mara.devera', 'email' => 'mara.devera@demo-company.example']);
        $snapshots = DB::table('ams_app_state')->where('id', 1)->first();
        foreach ([$snapshots->state_json, $snapshots->baseline_json] as $payload) {
            $updated = ams_decode_state_payload($payload);
            $this->assertSame('DC-B-08401', $updated['assets'][0]['bizboxCode']);
            $this->assertSame('mara.devera@demo-company.example', $updated['users'][0]['email']);
            $this->assertSame('Imported for Demo Company.', $updated['audits'][0]['description']);
        }
    }

}
