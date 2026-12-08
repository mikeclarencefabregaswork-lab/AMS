<?php

declare(strict_types=1);

namespace App\Http\Controllers\Ams;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

final class AwsSsoController
{
    public function start(Request $request): RedirectResponse
    {
        [, $url] = $this->settings();
        $state = bin2hex(random_bytes(32));
        $verifier = bin2hex(random_bytes(32));
        $request->session()->put('ams_aws_sign_in', [
            'state' => $state,
            'verifier' => $verifier,
            'expires_at' => time() + 300,
        ]);

        return redirect()->away($url . '/sso/ams/authorize?' . http_build_query([
            'state' => $state,
            'challenge' => hash('sha256', $verifier),
        ]), 303)->header('Referrer-Policy', 'no-referrer');
    }

    public function callback(Request $request): RedirectResponse
    {
        [$key, $url] = $this->settings();
        $handoff = $request->session()->get('ams_aws_sign_in');
        $state = $request->query('state');
        $code = $request->query('code');
        abort_unless(
            is_array($handoff)
                && $handoff['expires_at'] > time()
                && $this->isHexToken($state)
                && is_string($code)
                && preg_match('/\A[A-Za-z0-9_-]{43}\z/', $code) === 1
                && hash_equals($handoff['state'], $state),
            400,
            'This AWS sign-in request expired. Open AMS again from AWS.',
        );
        $request->session()->forget('ams_aws_sign_in');
        $verifier = $handoff['verifier'];

        try {
            $response = Http::acceptJson()
                ->withoutRedirecting()
                ->connectTimeout(2)
                ->timeout(5)
                ->withHeaders(['X-AWS-Signature' => hash_hmac('sha256', "exchange:$code:$verifier", $key)])
                ->post($url . '/sso/ams/exchange', ['code' => $code, 'verifier' => $verifier]);
        } catch (ConnectionException) {
            abort(503, 'AWS sign-in is temporarily unavailable.');
        }

        $subject = $response->json('subject');
        $signature = $response->json('signature');
        $awsSession = $response->json('session');
        abort_unless(
            $response->successful()
                && is_string($subject)
                && preg_match('/\A[1-9][0-9]*\z/', $subject) === 1
                && $this->isHexToken($awsSession)
                && $this->isHexToken($signature)
                && hash_equals(hash_hmac('sha256', "subject:$code:$subject:$awsSession", $key), $signature),
            403,
            'AWS could not verify this sign-in. Open AMS again from AWS.',
        );

        $links = config('ams.aws_sso.accounts');
        $accountId = is_array($links) ? ($links[$subject] ?? null) : null;
        abort_unless(is_string($accountId) && $accountId !== '', 403, 'This AWS account has no linked AMS account.');

        $user = DB::table('ams_users')->where('id', $accountId)->where('active', true)->first();
        abort_unless($user !== null, 403, 'The linked AMS account is unavailable.');
        ams_start_user_session($request, (array) $user, awsSession: $awsSession);

        return to_route('workspace', ['page' => 'dashboard'])->header('Referrer-Policy', 'no-referrer');
    }

    private function settings(): array
    {
        $key = config('ams.aws_sso.key');
        $url = config('ams.aws_sso.url');
        $origin = is_string($url) ? parse_url($url) : false;
        $scheme = $origin['scheme'] ?? '';
        $host = $origin['host'] ?? '';
        $loopback = in_array($host, ['localhost', '127.0.0.1', '[::1]'], true);

        abort_unless(
            $this->isHexToken($key) && $host !== '' && ($scheme === 'https' || ($scheme === 'http' && $loopback)),
            404,
            'AWS sign-in is unavailable.',
        );

        return [$key, rtrim($url, '/')];
    }

    private function isHexToken(mixed $value): bool
    {
        return is_string($value) && preg_match('/\A[0-9a-f]{64}\z/', $value) === 1;
    }
}
