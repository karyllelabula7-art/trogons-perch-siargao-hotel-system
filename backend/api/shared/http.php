<?php

require_once __DIR__ . '/../../config/database.php';
require_once __DIR__ . '/remember-me.php';

function api_json(int $status, array $payload): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(
        $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
    );
    exit;
}

function api_is_production(): bool
{
    return defined('APP_ENVIRONMENT') && APP_ENVIRONMENT === 'production';
}

function api_uses_secure_cookies(): bool
{
    return defined('APP_ENVIRONMENT') &&
        in_array(APP_ENVIRONMENT, ['staging', 'production'], true);
}

function api_demo_payment_is_enabled(): bool
{
    if (!defined('APP_ENVIRONMENT') ||
        !in_array(APP_ENVIRONMENT, ['development', 'staging'], true) ||
        getenv('PAYMENT_DEMO_MODE') !== 'enabled') {
        return false;
    }

    $baseUrl = rtrim((string) getenv('BOOKING_PUBLIC_BASE_URL'), '/');
    $scheme = strtolower((string) parse_url($baseUrl, PHP_URL_SCHEME));
    $host = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));
    if (filter_var($baseUrl, FILTER_VALIDATE_URL) === false ||
        !in_array($scheme, ['http', 'https'], true) ||
        $host === '') {
        return false;
    }

    if (APP_ENVIRONMENT === 'staging') {
        return $scheme === 'https' &&
            !in_array($host, ['localhost', '127.0.0.1', '::1'], true) &&
            str_contains($host, '.');
    }

    return true;
}

function api_payment_environment_is_valid(string $mode, ?string $publicBaseUrl = null): bool
{
    if (!in_array($mode, ['test', 'live'], true)) {
        return false;
    }
    if (!api_is_production()) {
        return true;
    }
    if ($mode !== 'live') {
        return false;
    }

    return $publicBaseUrl === null ||
        strtolower((string) parse_url($publicBaseUrl, PHP_URL_SCHEME)) === 'https';
}

function api_paymongo_checkout_is_configured(): bool
{
    $secretKey = getenv('PAYMONGO_SECRET_KEY');
    $webhookSecret = getenv('PAYMONGO_WEBHOOK_SECRET');
    $mode = getenv('PAYMONGO_MODE') ?: 'test';
    $baseUrl = rtrim((string) getenv('BOOKING_PUBLIC_BASE_URL'), '/');
    $host = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));
    $localTestCheckout = defined('APP_ENVIRONMENT') &&
        APP_ENVIRONMENT === 'development' &&
        $mode === 'test' &&
        in_array($host, ['localhost', '127.0.0.1'], true) &&
        parse_url($baseUrl, PHP_URL_SCHEME) === 'http';

    return is_string($secretKey) && $secretKey !== '' &&
        ((is_string($webhookSecret) && $webhookSecret !== '') || $localTestCheckout) &&
        filter_var($baseUrl, FILTER_VALIDATE_URL) !== false &&
        in_array(parse_url($baseUrl, PHP_URL_SCHEME), ['http', 'https'], true) &&
        api_payment_environment_is_valid($mode, $baseUrl) &&
        str_starts_with($secretKey, $mode === 'live' ? 'sk_live_' : 'sk_test_');
}

function api_online_payment_provider(): ?string
{
    $provider = getenv('PAYMENT_PROVIDER');
    if ($provider === false || trim($provider) === '') {
        return 'paymongo';
    }

    $provider = strtolower(trim($provider));
    if ($provider === 'demo') {
        return api_demo_payment_is_enabled() ? 'demo' : null;
    }

    return in_array($provider, ['paymongo', 'xendit'], true) ? $provider : null;
}

function api_xendit_checkout_is_configured(): bool
{
    $secretKey = getenv('XENDIT_SECRET_KEY');
    $webhookToken = getenv('XENDIT_WEBHOOK_TOKEN');
    $mode = getenv('XENDIT_MODE') ?: 'test';
    $baseUrl = rtrim((string) getenv('BOOKING_PUBLIC_BASE_URL'), '/');
    $host = strtolower((string) parse_url($baseUrl, PHP_URL_HOST));

    return is_string($secretKey) && $secretKey !== '' &&
        is_string($webhookToken) && $webhookToken !== '' &&
        in_array($mode, ['test', 'live'], true) &&
        (api_is_production() ? $mode === 'live' : $mode === 'test') &&
        str_starts_with($secretKey, $mode === 'live' ? 'xnd_production_' : 'xnd_development_') &&
        filter_var($baseUrl, FILTER_VALIDATE_URL) !== false &&
        strtolower((string) parse_url($baseUrl, PHP_URL_SCHEME)) === 'https' &&
        !in_array($host, ['localhost', '127.0.0.1', '::1'], true) &&
        str_contains($host, '.');
}

function api_online_payment_provider_is_configured(?string $provider = null): bool
{
    $provider = $provider ?? api_online_payment_provider();
    if ($provider === 'demo') {
        return api_demo_payment_is_enabled();
    }
    if ($provider === 'paymongo') {
        return api_paymongo_checkout_is_configured();
    }
    if ($provider === 'xendit') {
        return api_xendit_checkout_is_configured();
    }

    return false;
}

function api_test_checkout_verification_available(?string $provider = null): bool
{
    $provider = $provider ?? api_online_payment_provider();
    $mode = $provider === 'xendit'
        ? (getenv('XENDIT_MODE') ?: 'test')
        : (getenv('PAYMONGO_MODE') ?: 'test');
    $secretKey = $provider === 'xendit'
        ? getenv('XENDIT_SECRET_KEY')
        : getenv('PAYMONGO_SECRET_KEY');
    $testKeyPrefix = $provider === 'xendit' ? 'xnd_development_' : 'sk_test_';

    return defined('APP_ENVIRONMENT') &&
        APP_ENVIRONMENT === 'development' &&
        $mode === 'test' &&
        is_string($secretKey) && str_starts_with($secretKey, $testKeyPrefix) &&
        function_exists('curl_init') &&
        in_array($provider, ['paymongo', 'xendit'], true);
}

function api_require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
        header('Allow: ' . $method);
        api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
    }
}

function api_query_string(string $name): string
{
    $value = $_GET[$name] ?? '';
    return is_string($value) ? trim($value) : '';
}

function api_query_integer(string $name, ?int $default = null): ?int
{
    $value = $_GET[$name] ?? null;
    if ($value === null) {
        return $default;
    }
    if (!is_string($value) && !is_int($value)) {
        return null;
    }

    $integer = filter_var($value, FILTER_VALIDATE_INT);
    return $integer === false ? null : $integer;
}

function api_request_data(): array
{
    $raw = file_get_contents('php://input');
    $decoded = json_decode($raw, false);
    if (!is_object($decoded)) {
        api_json(400, ['success' => false, 'message' => 'Request body must be a valid JSON object.']);
    }

    return get_object_vars($decoded);
}

function api_body_string(array $data, string $field, bool $required = true): ?string
{
    if (!array_key_exists($field, $data)) {
        if ($required) {
            api_json(422, ['success' => false, 'message' => $field . ' is required.']);
        }
        return null;
    }
    if ($data[$field] !== null && !is_string($data[$field])) {
        api_json(422, ['success' => false, 'message' => $field . ' must be a string.']);
    }

    $value = trim((string) $data[$field]);
    if ($required && $value === '') {
        api_json(422, ['success' => false, 'message' => $field . ' is required.']);
    }
    return $value === '' ? null : $value;
}

function api_body_integer(array $data, string $field, bool $required = true): ?int
{
    if (!array_key_exists($field, $data)) {
        if ($required) {
            api_json(422, ['success' => false, 'message' => $field . ' is required.']);
        }
        return null;
    }
    if (!is_int($data[$field])) {
        api_json(422, ['success' => false, 'message' => $field . ' must be an integer.']);
    }
    return $data[$field];
}

function api_reject_unknown_fields(array $data, array $allowed): void
{
    $unknown = array_diff(array_keys($data), $allowed);
    if ($unknown !== []) {
        api_json(422, [
            'success' => false,
            'message' => 'Unsupported field: ' . (string) reset($unknown) . '.',
        ]);
    }
}

function api_require_fields(array $data, array $required): void
{
    $missing = array_diff($required, array_keys($data));
    if ($missing !== []) {
        api_json(422, [
            'success' => false,
            'message' => 'Missing required field: ' . (string) reset($missing) . '.',
        ]);
    }
}

function api_request_id(bool $required = true): ?int
{
    if (!array_key_exists('id', $_GET)) {
        if ($required) {
            api_json(422, ['success' => false, 'message' => 'A valid id query parameter is required.']);
        }
        return null;
    }

    $id = api_query_integer('id');
    if ($id === null || $id < 1) {
        api_json(422, ['success' => false, 'message' => 'The id query parameter must be a positive integer.']);
    }
    return $id;
}

function api_audit(PDO $pdo, int $actorId, string $action, string $entityType, string $entityId, array $details): void
{
    $stmt = $pdo->prepare("
        INSERT INTO audit_log (actor_user_id, action, entity_type, entity_id, details_json)
        VALUES (:actor_id, :action, :entity_type, :entity_id, :details)
    ");
    $stmt->execute([
        ':actor_id' => $actorId,
        ':action' => $action,
        ':entity_type' => $entityType,
        ':entity_id' => $entityId,
        ':details' => json_encode(
            $details,
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE
        ),
    ]);
}

function api_database(): PDO
{
    return Database::getConnection();
}

function api_client_ip(): string
{
    $remoteAddress = $_SERVER['REMOTE_ADDR'] ?? '';
    if (!is_string($remoteAddress) || filter_var($remoteAddress, FILTER_VALIDATE_IP) === false) {
        return 'unknown';
    }

    $trustedProxySetting = getenv('TRUSTED_PROXY_IPS');
    $trustedProxies = is_string($trustedProxySetting)
        ? array_filter(array_map('trim', explode(',', $trustedProxySetting)))
        : [];
    // Only trust the forwarded client address when the immediate proxy is explicitly allowlisted.
    if (in_array($remoteAddress, $trustedProxies, true)) {
        $forwardedAddress = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '';
        if (is_string($forwardedAddress) && filter_var($forwardedAddress, FILTER_VALIDATE_IP) !== false) {
            return $forwardedAddress;
        }
    }

    return $remoteAddress;
}

function api_rate_limit(string $scope, string $identity, int $limit, int $windowSeconds): ?int
{
    if (!preg_match('/\A[a-z0-9_-]{1,32}\z/', $scope) ||
        $limit < 1 || $windowSeconds < 1 || $windowSeconds > 86400) {
        throw new InvalidArgumentException('Invalid authentication rate-limit configuration.');
    }

    $keyHash = hash('sha256', $identity);
    $windowInterval = 'INTERVAL ' . $windowSeconds . ' SECOND';
    $pdo = api_database();
    static $prunedExpiredBuckets = false;
    if (!$prunedExpiredBuckets) {
        $cleanup = $pdo->prepare("
            DELETE FROM auth_rate_limits
            WHERE window_started_at <= UTC_TIMESTAMP() - INTERVAL 1 DAY
            LIMIT 100
        ");
        $cleanup->execute();
        $prunedExpiredBuckets = true;
    }

    $upsert = $pdo->prepare("
        INSERT INTO auth_rate_limits (scope, key_hash, window_started_at, attempt_count)
        VALUES (:scope, :key_hash, UTC_TIMESTAMP(), 1)
        ON DUPLICATE KEY UPDATE
            attempt_count = IF(
                window_started_at <= UTC_TIMESTAMP() - {$windowInterval},
                1,
                attempt_count + 1
            ),
            window_started_at = IF(
                window_started_at <= UTC_TIMESTAMP() - {$windowInterval},
                UTC_TIMESTAMP(),
                window_started_at
            )
    ");
    $upsert->execute([
        ':scope' => $scope,
        ':key_hash' => $keyHash,
    ]);

    $status = $pdo->prepare("
        SELECT attempt_count,
            GREATEST(
                1,
                TIMESTAMPDIFF(
                    SECOND,
                    UTC_TIMESTAMP(),
                    window_started_at + {$windowInterval}
                )
            ) AS retry_after
        FROM auth_rate_limits
        WHERE scope = :scope
            AND key_hash = :key_hash
            AND window_started_at > UTC_TIMESTAMP() - {$windowInterval}
        LIMIT 1
    ");
    $status->execute([
        ':scope' => $scope,
        ':key_hash' => $keyHash,
    ]);
    $bucket = $status->fetch(PDO::FETCH_ASSOC);

    if (!$bucket || (int) $bucket['attempt_count'] <= $limit) {
        return null;
    }

    return (int) $bucket['retry_after'];
}

function api_enforce_rate_limit(
    string $scope,
    string $identity,
    int $limit,
    int $windowSeconds,
    string $message
): void {
    $retryAfter = api_rate_limit($scope, $identity, $limit, $windowSeconds);
    if ($retryAfter === null) {
        return;
    }

    header('Retry-After: ' . $retryAfter);
    api_json(429, [
        'success' => false,
        'message' => $message,
        'retry_after' => $retryAfter,
    ]);
}

function api_start_session(): void
{
    if (session_status() !== PHP_SESSION_ACTIVE) {
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'secure' => api_uses_secure_cookies() || (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }
    api_restore_remembered_session();
}

function api_current_user(): ?array
{
    api_start_session();

    if (empty($_SESSION['user_id'])) {
        return null;
    }

    return [
        'id' => (int) $_SESSION['user_id'],
    ];
}

function api_require_role(string $role): array
{
    $user = api_current_user();
    if ($user === null) {
        api_json(401, ['success' => false, 'message' => 'Authentication required.']);
    }

    $stmt = api_database()->prepare(
        'SELECT role, is_active, email_verified_at FROM users WHERE id = :id'
    );
    $stmt->execute([':id' => $user['id']]);
    $account = $stmt->fetch();
    if (!$account || !(bool) $account['is_active']) {
        $_SESSION = [];
        session_destroy();
        api_json(401, ['success' => false, 'message' => 'Authentication required.']);
    }
    if ($account['role'] !== $role) {
        api_json(403, ['success' => false, 'message' => 'You are not allowed to access this resource.']);
    }
    if ($account['role'] === 'guest' && $account['email_verified_at'] === null) {
        api_json(403, [
            'success' => false,
            'message' => 'Verify your email address before using your guest account.',
        ]);
    }
    $user['role'] = $account['role'];
    return $user;
}

function api_require_admin_write(): array
{
    $user = api_require_role('admin');
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    $requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

    if (!is_string($sessionToken) || $sessionToken === '' ||
        !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
        api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
    }

    return $user;
}

function api_date(string $value, string $field): DateTimeImmutable
{
    $date = DateTimeImmutable::createFromFormat(
        '!Y-m-d',
        $value,
        new DateTimeZone('Asia/Manila')
    );
    $errors = DateTimeImmutable::getLastErrors();

    if (
        $date === false ||
        ($errors !== false && ($errors['warning_count'] > 0 || $errors['error_count'] > 0)) ||
        $date->format('Y-m-d') !== $value
    ) {
        api_json(422, ['success' => false, 'message' => $field . ' must be a valid YYYY-MM-DD date.']);
    }

    return $date;
}

function api_database_error(string $context, PDOException $exception): void
{
    error_log('[' . $context . '] ' . $exception->getMessage());
    api_json(500, ['success' => false, 'message' => 'The request could not be completed. Please try again later.']);
}
