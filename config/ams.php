<?php

return [
    'company' => 'Demo Company',
    'demo_access' => env('AMS_DEMO_ACCESS', false),
    'login_username' => env('AMS_LOGIN_USERNAME', ''),
    'login_password' => env('AMS_LOGIN_PASSWORD', ''),
    'aws_sso' => [
        'url' => env('AWS_SSO_URL', 'http://localhost:8000'),
        'key' => env('AWS_SSO_KEY'),
        'accounts' => json_decode((string) env('AWS_SSO_ACCOUNTS', '{}'), true),
    ],
];
