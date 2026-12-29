<?php

function api_remember_cookie_options(int $expires): array
{
    return [
        'expires' => $expires,
        'path' => '/',
        'secure' => api_uses_secure_cookies() ||
            (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        'httponly' => true,
        'samesite' => 'Lax',
    ];
}

function api_clear_remember_cookie(): void
{
    setcookie('remember_token', '', api_remember_cookie_options(time() - 3600));
    unset($_COOKIE['remember_token']);
}

function api_remember_cookie_parts(): ?array
{
    $value = $_COOKIE['remember_token'] ?? null;
    if (!is_string($value) ||
        !preg_match('/\A([a-f0-9]{32}):([a-f0-9]{64})\z/', $value, $matches)) {
        return null;
    }

    return [
        'selector' => $matches[1],
        'token' => $matches[2],
    ];
}

function api_revoke_remember_cookie(PDO $pdo): void
{
    $parts = api_remember_cookie_parts();
    if ($parts !== null) {
        $stmt = $pdo->prepare('DELETE FROM remember_tokens WHERE selector = :selector');
        $stmt->execute([':selector' => $parts['selector']]);
    }
    api_clear_remember_cookie();
}

function api_issue_remember_cookie(PDO $pdo, int $userId): string
{
    api_revoke_remember_cookie($pdo);
    $pdo->exec('DELETE FROM remember_tokens WHERE expires_at <= UTC_TIMESTAMP()');

    $selector = bin2hex(random_bytes(16));
    $token = bin2hex(random_bytes(32));
    $expires = time() + (30 * 24 * 60 * 60);
    $expiresAt = gmdate('Y-m-d H:i:s', $expires);
    $stmt = $pdo->prepare("
        INSERT INTO remember_tokens (user_id, selector, token_hash, expires_at)
        VALUES (:user_id, :selector, :token_hash, :expires_at)
    ");
    $stmt->execute([
        ':user_id' => $userId,
        ':selector' => $selector,
        ':token_hash' => hash('sha256', $token),
        ':expires_at' => $expiresAt,
    ]);

    $cookieValue = $selector . ':' . $token;
    if (!setcookie('remember_token', $cookieValue, api_remember_cookie_options($expires))) {
        $pdo->prepare('DELETE FROM remember_tokens WHERE selector = :selector')
            ->execute([':selector' => $selector]);
        api_json(500, [
            'success' => false,
            'message' => 'The persistent sign-in could not be saved. Please try again.',
        ]);
    }

    return $cookieValue;
}

function api_restore_remembered_session(): void
{
    if (!empty($_SESSION['user_id']) || !array_key_exists('remember_token', $_COOKIE)) {
        return;
    }

    $parts = api_remember_cookie_parts();
    if ($parts === null) {
        api_clear_remember_cookie();
        return;
    }

    try {
        $pdo = api_database();
        $stmt = $pdo->prepare("
            SELECT rt.user_id, rt.token_hash, rt.expires_at,
                account.first_name, account.last_name, account.email,
                account.role, account.is_active AS account_is_active,
                account.email_verified_at
            FROM remember_tokens AS rt
            LEFT JOIN users AS account ON account.id = rt.user_id
            WHERE rt.selector = :selector
            LIMIT 1
        ");
        $stmt->execute([':selector' => $parts['selector']]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);
    } catch (PDOException $exception) {
        api_database_error('Remember Me Session Restore', $exception);
    }

    if (!$record) {
        api_clear_remember_cookie();
        return;
    }

    if ($record['account_is_active'] === null || !(bool) $record['account_is_active'] ||
        ($record['role'] === 'guest' && $record['email_verified_at'] === null) ||
        strtotime($record['expires_at'] . ' UTC') <= time()) {
        $pdo->prepare('DELETE FROM remember_tokens WHERE selector = :selector')
            ->execute([':selector' => $parts['selector']]);
        api_clear_remember_cookie();
        return;
    }

    if (!hash_equals((string) $record['token_hash'], hash('sha256', $parts['token']))) {
        api_clear_remember_cookie();
        return;
    }

    $pdo->prepare("
        UPDATE remember_tokens
        SET last_used_at = UTC_TIMESTAMP()
        WHERE selector = :selector
    ")->execute([':selector' => $parts['selector']]);

    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $record['user_id'];
    $_SESSION['user_name'] = $record['first_name'] . ' ' . $record['last_name'];
    $_SESSION['user_email'] = $record['email'];
    $_SESSION['user_role'] = $record['role'];
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}
