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
}
