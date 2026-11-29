<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class MysqlWorkflowsTest extends TestCase
{
    public function test_asset_agreement_history_document_and_notification_workflows(): void
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Set AMS_TEST_MYSQL=1 and configure the disposable ams_test database.');
        }
        $this->assertSame('mysql', config('database.default'));
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());
        DB::table('ams_users')->insert([
            'id' => 'user-admin',
            'name' => 'Test Administrator',
            'username' => 'integration',
            'role_name' => 'System Administrator',
            'password_hash' => Hash::make('integration-password'),
            'permissions_json' => '[]',
        ]);

        $login = ['username' => 'integration', 'password' => 'integration-password', 'remember' => true];
        $this->postJson('/api/auth.php', $login)->assertStatus(419);
        $token = $this->getJson('/api/auth.php')->assertOk()->json('csrfToken');
        $loggedIn = $this->postJson('/api/auth.php', $login, ['X-CSRF-Token' => $token])
            ->assertOk()->assertJsonPath('user.username', 'integration');
        $this->assertNotSame($token, $loggedIn->json('csrfToken'));
        $headers = ['X-CSRF-Token' => $loggedIn->json('csrfToken')];

        $this->get('/dashboard.php?view=compact')->assertRedirect('app.php?page=dashboard&view=compact');
        $this->get('/app.php?page=asset-list')->assertOk()->assertSee('app-bootstrap.js');
        $this->get('/diagnostics.php')->assertOk()->assertSee('All checks passed');

        $asset = ['assetId' => 'AMS-B-100', 'equipment' => 'Test Monitor', 'serial' => 'MON-100', 'value' => 99.50];
        $this->postJson('/api/assets.php', ['asset' => $asset], $headers)
            ->assertOk()->assertJsonPath('asset.equipment', 'Test Monitor');
        $this->assertDatabaseHas('asset_info', ['asset_id' => 'AMS-B-100', 'purchase_price' => '99.50']);
        $this->postJson('/api/assets.php', ['asset' => $asset], $headers)->assertConflict();
        $asset['equipment'] = 'Test Monitor Revised';
        $this->postJson('/api/assets.php', ['action' => 'update', 'asset' => $asset], $headers)
            ->assertOk()->assertJsonPath('asset.equipment', 'Test Monitor Revised');
        $this->getJson('/api/audit-log.php?search=monitor&pageSize=25')
            ->assertOk()->assertJsonPath('totalRows', 2)->assertJsonPath('pageSize', 25);

        $state = $this->getJson('/api/state.php')->assertOk()->json('state');
        $state['categories'][] = ['id' => 'category-monitors', 'name' => 'Monitors', 'active' => true];
        $state['rental'][] = ['id' => 'rental-test', 'equipment' => 'Loan Monitor', 'serial' => 'LOAN-100'];
        $state['tieups'][] = ['id' => 'tieup-test', 'equipment' => 'Partner Monitor', 'serial' => 'PARTNER-100'];
        $this->putJson('/api/state.php', ['state' => $state], $headers)->assertOk();
        $this->assertDatabaseHas('category_list', ['category_name' => 'Monitors']);
        $this->assertDatabaseHas('rental_info', ['record_id' => 'rental-test']);
        $this->assertDatabaseHas('tieup_info', ['record_id' => 'tieup-test']);

        foreach (['asset' => 'AMS-B-100', 'rental' => 'rental-test', 'tieup' => 'tieup-test'] as $source => $record) {
            $history = ['source' => $source, 'recordId' => $record, 'entry' => [
                'serviceDate' => '2020-01-01', 'serviceType' => 'Preventive Maintenance',
                'notes' => 'Test maintenance completed', 'reportNo' => 'REPORT-100',
            ]];
            $this->postJson('/api/history.php', $history, $headers)->assertOk();
            $this->getJson('/api/audit-log.php?source=' . $source . '&search=maintenance')
                ->assertOk()->assertJsonPath('totalRows', 1);
            if ($source !== 'asset') {
                $this->postJson('/api/history.php', $history, $headers)->assertConflict();
            }
        }

        $contents = "AMS attachment verification\n";
        $this->post('/api/files.php', [
            'id' => 'document-test',
            'asset_id' => 'AMS-B-100',
            'file' => UploadedFile::fake()->createWithContent('test.txt', $contents),
        ], $headers)->assertOk()->assertJsonPath('type', 'text/plain');
        $download = $this->get('/api/files.php?id=document-test&download=1')->assertOk();
        $download->assertHeader('Content-Disposition', 'attachment; filename="test.txt"');
        $this->assertSame($contents, $download->getContent());
        $this->deleteJson('/api/files.php?id=document-test', [], $headers)->assertOk();
        $this->get('/api/files.php?id=document-test')->assertNotFound();

        $this->postJson('/api/notifications.php', ['notification' => ['id' => 'pms-test', 'title' => 'PMS due']], $headers)->assertOk();
        $this->postJson('/api/notifications.php', ['action' => 'mark-read', 'ids' => ['pms-test']], $headers)
            ->assertOk()->assertJsonPath('updated', 1);
        $this->getJson('/api/state.php')->assertOk()->assertJsonPath('state.assets.0.equipment', 'Test Monitor Revised');
        $this->postJson('/api/auth.php', ['action' => 'logout'], $headers)->assertOk();
        $this->getJson('/api/state.php')->assertUnauthorized();
    }

    public function test_profile_updates_the_signed_in_user_and_directory(): void
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Configure the disposable ams_test database.');
        }
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());

        $hash = Hash::make('integration-password');
        DB::table('ams_users')->insert([
            [
                'id' => 'user-admin', 'name' => 'System Administrator', 'username' => 'admin',
                'email' => 'admin@demo-company.example', 'role_name' => 'System Administrator',
                'password_hash' => $hash, 'permissions_json' => '[]',
            ],
            [
                'id' => 'user-viewer', 'name' => 'Nina Santos', 'username' => 'nina',
                'email' => 'nina@demo-company.example', 'role_name' => 'Viewer',
                'password_hash' => $hash, 'permissions_json' => '["dashboard","assets.view"]',
            ],
        ]);

        $this->putJson('/api/profile.php', [])->assertUnauthorized();
        $token = $this->getJson('/api/auth.php')->json('csrfToken');
        $token = $this->postJson('/api/auth.php', ['username' => 'nina', 'password' => 'integration-password'], [
            'X-CSRF-Token' => $token,
        ])->assertOk()->json('csrfToken');
        $headers = ['X-CSRF-Token' => $token];
        $before = $this->getJson('/api/state.php')->assertOk()->json('state');
        $attempt = $before;
        $attempt['users'][0]['name'] = 'Nina Reyes';
        $this->putJson('/api/state.php', ['state' => $attempt], $headers)->assertForbidden();
        $this->putJson('/api/profile.php', ['name' => 'Nina Reyes'])->assertStatus(419);
        $this->putJson('/api/profile.php', ['name' => 'Nina Reyes', 'email' => 'admin@demo-company.example'], $headers)
            ->assertUnprocessable();
        $this->assertDatabaseHas('ams_users', ['id' => 'user-viewer', 'name' => 'Nina Santos']);

        $profile = ['name' => 'Nina Reyes', 'email' => 'nina.reyes@demo-company.example'];
        $this->putJson('/api/profile.php', $profile + [
            'id' => 'user-admin', 'role' => 'System Administrator', 'permissions' => ['database.manage'],
        ], $headers)->assertOk()->assertJsonPath('profile.name', 'Nina Reyes')
            ->assertJsonPath('profile.initials', 'NR')->assertJsonPath('profile.role', 'Viewer');
        $this->putJson('/api/profile.php', $profile, $headers)->assertOk()->assertJsonPath('audit', null);

        $this->assertDatabaseHas('ams_users', [
            'id' => 'user-viewer', 'name' => 'Nina Reyes', 'email' => $profile['email'],
            'role_name' => 'Viewer', 'password_hash' => $hash,
        ]);
        $this->assertDatabaseHas('ams_users', ['id' => 'user-admin', 'name' => 'System Administrator']);
        $this->assertSame(1, DB::table('audit_logs')->where('module_name', 'Profile')->count());
        $this->getJson('/api/auth.php')->assertOk()->assertJsonPath('user.name', 'Nina Reyes');
        $state = $this->getJson('/api/state.php')->assertOk()->json('state');
        $users = array_column($state['users'], null, 'id');
        $this->assertSame($profile['email'], $users['user-viewer']['email']);
        $this->assertSame(['dashboard', 'assets.view'], $users['user-viewer']['permissions']);
    }
}
