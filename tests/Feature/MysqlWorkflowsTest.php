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
        $this->get('/diagnostics.php')->assertOk()->assertSee('upload_max_filesize')->assertSee('post_max_size');

        $asset = ['assetId' => 'AMS-B-100', 'equipment' => 'Test Monitor', 'serial' => 'MON-100', 'value' => 99.50];
        $this->postJson('/api/assets.php', ['asset' => $asset], $headers)
            ->assertOk()->assertJsonPath('asset.equipment', 'Test Monitor');
        $this->assertDatabaseHas('asset_info', ['asset_id' => 'AMS-B-100', 'purchase_price' => '99.50']);
        $this->postJson('/api/assets.php', ['asset' => $asset], $headers)->assertConflict();
        $asset['equipment'] = 'Test Monitor Revised';
        $assetRevision = $this->getJson('/api/state.php')->json('revisions.assets');
        $this->postJson('/api/assets.php', ['action' => 'update', 'asset' => $asset, 'revision' => $assetRevision], $headers)
            ->assertOk()->assertJsonPath('asset.equipment', 'Test Monitor Revised');
        $this->getJson('/api/audit-log.php?search=monitor&pageSize=25')
            ->assertOk()->assertJsonPath('totalRows', 2)->assertJsonPath('pageSize', 25);

        $snapshot = $this->getJson('/api/state.php')->assertOk()->json();
        $state = $snapshot['state'];
        $state['categories'][] = ['id' => 'category-monitors', 'name' => 'Monitors', 'active' => true];
        $state['rental'][] = ['id' => 'rental-test', 'equipment' => 'Loan Monitor', 'serial' => 'LOAN-100'];
        $state['tieups'][] = ['id' => 'tieup-test', 'equipment' => 'Partner Monitor', 'serial' => 'PARTNER-100'];
        $changes = array_intersect_key($state, array_flip(['categories', 'rental', 'tieups']));
        $this->putJson('/api/state.php', ['changes' => $changes, 'revisions' => $snapshot['revisions']], $headers)->assertOk();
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
        $before = $this->getJson('/api/state.php')->assertOk()->json();
        $this->assertSame(['user-viewer'], array_column($before['state']['users'], 'id'));
        $users = $before['state']['users'];
        $users[0]['name'] = 'Nina Reyes';
        $this->putJson('/api/state.php', [
            'changes' => ['users' => $users], 'revisions' => $before['revisions'],
        ], $headers)->assertForbidden();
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

    public function test_stale_collection_save_preserves_the_first_saved_edit(): void
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Configure the disposable ams_test database.');
        }
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());
        DB::table('ams_users')->insert([
            'id' => 'user-admin', 'name' => 'Administrator', 'username' => 'admin',
            'role_name' => 'System Administrator', 'password_hash' => Hash::make('test-password'), 'permissions_json' => '[]',
        ]);
        DB::table('asset_info')->insert([
            ['asset_id' => 'AMS-B-101', 'equipment_name' => 'Test Monitor', 'a_location' => 'Room A'],
            ['asset_id' => 'AMS-B-102', 'equipment_name' => 'Test Pump', 'a_location' => 'Room B'],
        ]);

        $this->withSession(['ams_user' => ['id' => 'user-admin'], '_token' => 'test-token']);
        $headers = ['X-CSRF-Token' => 'test-token'];
        $snapshot = $this->getJson('/api/state.php')->assertOk()->json();
        $first = $second = $snapshot['state']['assets'];
        $first[0]['location'] = 'Room C';
        $second[1]['location'] = 'Room D';
        $this->putJson('/api/state.php', ['changes' => ['assets' => $first], 'revisions' => $snapshot['revisions']], $headers)->assertOk();
        $this->putJson('/api/state.php', ['changes' => ['assets' => $second], 'revisions' => $snapshot['revisions']], $headers)->assertConflict();
        $this->assertDatabaseHas('asset_info', ['asset_id' => $first[0]['id'], 'a_location' => 'Room C']);
        $this->assertDatabaseHas('audit_logs', ['module_name' => 'Asset Registry', 'user_id' => 'user-admin', 'action_name' => 'UPDATED']);
        $this->putJson('/api/state.php', ['changes' => ['audits' => []], 'revisions' => []], $headers)->assertUnprocessable();
    }

    public function test_workspace_limits_department_data_and_rechecks_session_access(): void
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Configure the disposable ams_test database.');
        }
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());
        $hash = Hash::make('test-password');
        DB::table('ams_users')->insert([
            ['id' => 'user-admin', 'name' => 'Administrator', 'username' => 'admin',
                'role_name' => 'System Administrator', 'department_id' => null, 'password_hash' => $hash, 'permissions_json' => '[]'],
            ['id' => 'user-tech', 'name' => 'Technician', 'username' => 'tech', 'role_name' => 'Department Manager',
                'department_id' => 'department-1', 'password_hash' => $hash,
                'permissions_json' => '["assets.view","assets.manage","documents.manage","audit.view"]'],
        ]);
        DB::table('dept_list')->insert([
            ['key_id' => 1, 'department' => 'Clinical Engineering'],
            ['key_id' => 2, 'department' => 'Private Department'],
        ]);
        DB::table('asset_info')->insert([
            ['asset_id' => 'AMS-B-101', 'equipment_name' => 'Test Monitor', 'department' => 'Clinical Engineering'],
            ['asset_id' => 'AMS-B-102', 'equipment_name' => 'Other Department Asset', 'department' => 'Private Department'],
        ]);
        $this->withSession(['ams_user' => ['id' => 'user-admin'], '_token' => 'test-token']);
        foreach (['AMS-B-101' => 'own-document', 'AMS-B-102' => 'other-document'] as $assetId => $documentId) {
            $this->post('/api/files.php', [
                'id' => $documentId, 'asset_id' => $assetId,
                'file' => UploadedFile::fake()->createWithContent('test.txt', "Test data\n"),
            ], ['X-CSRF-Token' => 'test-token'])->assertOk();
        }

        $this->withSession(['ams_user' => ['id' => 'user-tech'], '_token' => 'test-token']);
        $snapshot = $this->getJson('/api/state.php')->assertOk()->json();
        $this->assertSame(['AMS-B-101'], array_column($snapshot['state']['assets'], 'id'));
        $this->assertSame(['own-document'], array_column($snapshot['state']['documents'], 'id'));
        $this->get('/api/files.php?id=own-document')->assertOk();
        $this->get('/api/files.php?id=other-document')->assertForbidden();
        $this->getJson('/api/audit-log.php')->assertOk()->assertJsonPath('totalRows', 1);
        $this->assertSame(['user-tech'], array_column($snapshot['state']['users'], 'id'));
        $this->get('/app.php?page=asset-list')->assertOk()->assertSee('Test Monitor')->assertDontSee('Other Department Asset');
        $assets = $snapshot['state']['assets'];
        $assets[0]['location'] = 'Engineering Shop';
        $this->putJson('/api/state.php', [
            'changes' => ['assets' => $assets], 'revisions' => $snapshot['revisions'],
        ], ['X-CSRF-Token' => 'test-token'])->assertOk();
        $this->assertDatabaseHas('asset_info', ['asset_id' => 'AMS-B-101', 'a_location' => 'Engineering Shop']);
        $this->assertDatabaseHas('asset_info', ['asset_id' => 'AMS-B-102', 'department' => 'Private Department']);

        $this->withSession(['ams_user' => ['id' => 'user-admin']])->getJson('/api/sql-backup.php')->assertOk();
        DB::table('ams_users')->where('id', 'user-admin')->update(['role_name' => 'Viewer']);
        $this->getJson('/api/sql-backup.php')->assertForbidden();
        DB::table('ams_users')->where('id', 'user-admin')->update(['active' => 0]);
        $this->getJson('/api/state.php')->assertUnauthorized();
    }
}
