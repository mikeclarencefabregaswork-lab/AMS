<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Tests\TestCase;

class SqlBackupTest extends TestCase
{
    private string $directory;

    protected function setUp(): void
    {
        parent::setUp();
        $this->directory = sys_get_temp_dir() . '/ams-sql-backup-' . bin2hex(random_bytes(8));
        config(['ams-backup.directory' => $this->directory]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->directory);
        parent::tearDown();
    }

    public function test_sql_backup_requires_a_system_administrator(): void
    {
        $this->getJson('/api/sql-backup.php')->assertUnauthorized();
        $this->withSession(['ams_user' => [
            'id' => $this->createAccount('Staff'),
        ]])->getJson('/api/sql-backup.php?download=1')->assertForbidden();
    }

    public function test_administrator_can_download_only_the_latest_finished_backup(): void
    {
        $this->withSession(['ams_user' => ['id' => $this->createAccount('System Administrator')]]);
        $this->getJson('/api/sql-backup.php')->assertOk()->assertJsonPath('backup', null);
        $this->getJson('/api/sql-backup.php?download=1')->assertNotFound();

        mkdir($this->directory, 0700);
        file_put_contents($this->directory . '/ams-2026-11-29.sql', 'earlier SQL');
        file_put_contents($this->directory . '/ams-2026-11-30.sql', 'latest SQL');
        file_put_contents($this->directory . '/ams-2026-12-01.sql', '');
        file_put_contents($this->directory . '/.ams-dump-partial', 'partial SQL');

        $this->getJson('/api/sql-backup.php')->assertOk()
            ->assertJsonPath('backup.filename', 'ams-2026-11-30.sql');
        $response = $this->get('/api/sql-backup.php?download=1')
            ->assertOk()->assertDownload('ams-2026-11-30.sql');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertInstanceOf(BinaryFileResponse::class, $response->baseResponse);
        $this->assertSame('latest SQL', $response->baseResponse->getFile()->getContent());
    }

    public function test_old_baseline_reset_request_is_retired(): void
    {
        $this->withSession([
            'ams_user' => ['id' => $this->createAccount('System Administrator')],
            '_token' => 'known-token',
        ])->postJson('/api/state.php', ['action' => 'reset'], ['X-CSRF-Token' => 'known-token'])
            ->assertGone();
    }

    private function createAccount(string $role): string
    {
        if (getenv('AMS_TEST_MYSQL') !== '1') {
            $this->markTestSkipped('Configure the disposable ams_test database.');
        }
        $this->assertSame('ams_test', DB::connection()->getDatabaseName());
        $this->assertSame(0, Artisan::call('migrate:fresh', ['--force' => true]), Artisan::output());
        DB::table('ams_users')->insert([
            'id' => 'user-backup-test', 'name' => 'Backup Test User', 'username' => 'backup-test',
            'role_name' => $role, 'permissions_json' => '[]', 'password_hash' => Hash::make('test-password'),
        ]);
        return 'user-backup-test';
    }
}
