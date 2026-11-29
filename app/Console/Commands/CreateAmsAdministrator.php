<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

final class CreateAmsAdministrator extends Command
{
    protected $signature = 'ams:admin {--demo : Create the original demo sign-in for local use}';

    protected $description = 'Create the initial AMS administrator';

    public function handle(): int
    {
        $demo = $this->option('demo');
        if ($demo && (!app()->isLocal() || !config('ams.demo_access'))) {
            $this->error('Enable AMS_DEMO_ACCESS in a local environment to create the demo administrator.');
            return self::FAILURE;
        }

        $users = DB::table('ams_users');
        if ((clone $users)->where('id', 'user-admin')->orWhere('username', 'admin')->exists()) {
            $this->error('An AMS administrator already exists. Manage that account from User Rights.');
            return self::FAILURE;
        }

        $password = $demo ? 'password' : $this->secret('Administrator password (at least 12 characters)');
        if (!$demo && (!is_string($password) || strlen($password) < 12 || strlen($password) > 72)) {
            $this->error('Enter a password of 12 to 72 bytes.');
            return self::FAILURE;
        }

        $users->insert([
            'id' => 'user-admin',
            'name' => 'System Administrator',
            'username' => 'admin',
            'role_name' => 'System Administrator',
            'active' => 1,
            'permissions_json' => json_encode([
                'dashboard', 'assets.view', 'assets.manage', 'pms.manage', 'agreements.manage',
                'documents.manage', 'reports.view', 'database.manage', 'audit.view',
            ], JSON_THROW_ON_ERROR),
            'password_hash' => Hash::make($password),
            'initials' => 'SA',
        ]);
        DB::table('ams_app_state')->where('id', 1)->update(['state_json' => '']);
        $this->info('Created the AMS administrator (username: admin).');

        return self::SUCCESS;
    }
}
