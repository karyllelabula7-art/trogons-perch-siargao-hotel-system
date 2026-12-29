<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');
api_require_role('admin');

$emailConfigPath = getenv('TP_BREVO_SMTP_CONFIG');
$emailSender = getenv('TP_PASSWORD_RESET_FROM_EMAIL');
$otpKey = getenv('TP_PASSWORD_RESET_OTP_KEY');
$emailConfig = is_string($emailConfigPath) && $emailConfigPath !== '' && is_readable($emailConfigPath)
    ? @parse_ini_file($emailConfigPath, true, INI_SCANNER_RAW)
    : false;
$smtp = is_array($emailConfig) ? ($emailConfig['sendmail'] ?? null) : null;
$emailReady = is_array($smtp) &&
    ($smtp['smtp_server'] ?? '') === 'smtp-relay.brevo.com' &&
    ($smtp['smtp_port'] ?? '') === '587' &&
    ($smtp['auth_username'] ?? '') !== '' &&
    ($smtp['auth_password'] ?? '') !== '' &&
    is_string($emailSender) && filter_var($emailSender, FILTER_VALIDATE_EMAIL) &&
    is_string($otpKey) && strlen($otpKey) >= 64;

$paymentProvider = api_online_payment_provider();
$paymentMode = $paymentProvider === 'demo'
    ? 'demo'
    : ($paymentProvider === 'xendit'
        ? (getenv('XENDIT_MODE') ?: 'test')
        : (getenv('PAYMONGO_MODE') ?: 'test'));
$paymentReady = api_online_payment_provider_is_configured($paymentProvider) &&
    ($paymentProvider === 'demo' || function_exists('curl_init'));
$paymentLabel = $paymentProvider === 'xendit'
    ? 'Xendit online payments'
    : ($paymentProvider === 'demo'
        ? 'Presentation demo payments only'
        : ($paymentProvider === 'paymongo' ? 'PayMongo online payments' : 'Online payments'));

try {
    api_database()->query('SELECT 1');
    api_json(200, [
        'success' => true,
        'components' => [
            'database' => ['status' => 'ready', 'label' => 'Database connection'],
            'online_payments' => [
                'status' => $paymentReady ? 'ready' : 'needs_setup',
                'label' => $paymentLabel,
                'mode' => $paymentReady ? $paymentMode : null,
            ],
            'email' => [
                'status' => $emailReady ? 'ready' : 'needs_setup',
                'label' => 'Password reset email',
            ],
            'sms' => [
                'status' => 'not_configured',
                'label' => 'SMS delivery',
            ],
        ],
    ]);
} catch (PDOException $exception) {
    api_database_error('Admin System Status API', $exception);
}
