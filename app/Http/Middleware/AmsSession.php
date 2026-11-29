<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Illuminate\Session\Middleware\StartSession;

final class AmsSession extends StartSession
{
    protected function getCookieExpirationDate()
    {
        $rememberUntil = (int) $this->manager->driver()->get('remember_until', 0);

        return $rememberUntil > time() ? $rememberUntil : 0;
    }
}
