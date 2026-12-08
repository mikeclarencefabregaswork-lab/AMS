<?php

namespace Tests\Feature;

use Tests\TestCase;

class WorkspaceTest extends TestCase
{
    public function test_original_login_and_authentication_contract(): void
    {
        $this->get('/')->assertOk()->assertSee('id="login-form"', false);
        $this->get('/index.php')->assertOk()->assertSee('CSS/login.css');
        $this->get('/app.php?page=dashboard')->assertRedirect('index.php?reason=session&return=%2Fapp.php%3Fpage%3Ddashboard');
        $this->getJson('/api/auth.php')->assertOk()->assertJsonPath('authenticated', false)->assertJsonStructure(['csrfToken']);
        $this->getJson('/api/state.php')->assertUnauthorized()->assertJsonPath('loginUrl', '../index.php');
    }

    public function test_aws_sign_in_requires_one_browser_session_and_a_verified_handoff(): void
    {
        config(['ams.aws_sso.key' => str_repeat('a', 64)]);
        $this->get('/auth/aws/callback')->assertBadRequest();

        $start = $this->get('/auth/aws/start')->assertStatus(303);
        $url = $start->headers->get('Location');
        $this->assertStringStartsWith('http://localhost:8000/sso/ams/authorize?', $url);
        parse_str(parse_url($url, PHP_URL_QUERY), $query);
        $handoff = session('ams_aws_sign_in');
        $this->assertSame($handoff['state'], $query['state']);
        $this->assertSame(hash('sha256', $handoff['verifier']), $query['challenge']);

        $code = rtrim(strtr(base64_encode(str_repeat('c', 32)), '+/', '-_'), '=');
        $url = '/auth/aws/callback?code=' . $code . '&state=' . $query['state'];
        \Illuminate\Support\Facades\Http::fake([
            'http://localhost:8000/sso/ams/exchange' => \Illuminate\Support\Facades\Http::response([
                'subject' => '1',
                'signature' => str_repeat('d', 64),
            ]),
        ]);
        $this->get($url)->assertForbidden();
        $this->get($url)->assertBadRequest();
    }

    public function test_sign_in_prefills_credentials_only_on_the_configured_local_connection(): void
    {
        config(['ams.login_username' => 'admin', 'ams.login_password' => 'local-fixture']);
        $this->get('/index.php')->assertOk()
            ->assertSee('placeholder="Enter your username"', false)
            ->assertSee('placeholder="Enter your password"', false)
            ->assertDontSee('value="admin"', false)
            ->assertDontSee('local-fixture', false);

        $this->app->instance('env', 'local');
        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])
            ->get('http://localhost/index.php')->assertOk()
            ->assertSee('value="admin"', false)
            ->assertSee('autocomplete="current-password"', false)
            ->assertSee('value="local-fixture"', false);

        $this->get('http://ams.example/index.php')->assertOk()->assertDontSee('local-fixture', false);
        $this->get('http://localhost/index.php', ['X-Forwarded-For' => '192.0.2.1'])
            ->assertOk()->assertDontSee('local-fixture', false);
        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.1'])
            ->get('http://localhost/index.php')->assertOk()->assertDontSee('local-fixture', false);
    }
}
