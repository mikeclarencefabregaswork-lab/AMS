<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class AmsStateLock
{
    public function handle(Request $request, Closure $next): Response
    {
        if (!$request->session()->has('ams_user')) {
            return $next($request);
        }

        $db = ams_db();
        $lock = hash('sha256', 'ams-state:' . DB::connection()->getDatabaseName());
        $acquire = $db->prepare('SELECT GET_LOCK(?, 10)');
        $acquire->execute([$lock]);
        if ((int) $acquire->fetchColumn() !== 1) {
            return ams_json_response(['ok' => false, 'error' => 'The workspace is busy. Try again.'], 503);
        }

        try {
            return $next($request);
        } finally {
            $release = $db->prepare('SELECT RELEASE_LOCK(?)');
            $release->execute([$lock]);
        }
    }
}
