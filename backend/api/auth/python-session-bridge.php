<?php

require_once __DIR__ . '/../shared/http.php';

function python_bridge_secret(): ?string
{
    $secret = getenv('PYTHON_AUTH_BRIDGE_SECRET');
    if (is_string($secret) && preg_match('/\A[a-f0-9]{64}\z/', $secret)) {
        return $secret;
    }

    $envPath = dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . '.env';
    if (!is_file($envPath) || !is_readable($envPath)) {
        return null;
    }

    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) {
        return null;
    }
    foreach ($lines as $line) {
        if (preg_match('/\APYTHON_AUTH_BRIDGE_SECRET=([a-f0-9]{64})\z/', trim($line), $matches)) {
            return $matches[1];
        }
    }

    return null;
}

function python_bridge_cookie_data(): array
{
    return [
        'session_name' => session_name(),
        'session_id' => session_id(),
    ];
}

function python_bridge_auth_session(array $account, PDO $pdo, bool $remember): array
{
    session_regenerate_id(true);
    $_SESSION = [
        'user_id' => (int) $account['id'],
        'user_name' => $account['first_name'] . ' ' . $account['last_name'],
        'user_email' => $account['email'],
        'user_role' => $account['role'],
        'csrf_token' => bin2hex(random_bytes(32)),
    ];

    $rememberToken = null;
    if ($remember) {
        $rememberToken = api_issue_remember_cookie($pdo, (int) $account['id']);
    } else {
        api_revoke_remember_cookie($pdo);
    }

    return array_merge(python_bridge_cookie_data(), [
        'csrf_token' => $_SESSION['csrf_token'],
        'remember_token' => $rememberToken,
    ]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$secret = python_bridge_secret();
$timestamp = $_SERVER['HTTP_X_TP_BRIDGE_TIMESTAMP'] ?? '';
$signature = $_SERVER['HTTP_X_TP_BRIDGE_SIGNATURE'] ?? '';
$rawBody = file_get_contents('php://input');
if ($secret === null ||
    !is_string($timestamp) ||
    !preg_match('/\A[0-9]{10}\z/', $timestamp) ||
    abs(time() - (int) $timestamp) > 60 ||
    !is_string($signature) ||
    !preg_match('/\A[a-f0-9]{64}\z/', $signature) ||
    !is_string($rawBody) ||
    !hash_equals(
        hash_hmac('sha256', $timestamp . "\n" . $rawBody, hex2bin($secret)),
        $signature
    )) {
    api_json(403, ['success' => false, 'message' => 'Bridge authorization failed.']);
}

$data = json_decode($rawBody, true);
if (!is_array($data)) {
    api_json(400, ['success' => false, 'message' => 'Invalid request body.']);
}

api_start_session();
$action = $data['action'] ?? '';

try {
    $pdo = api_database();

    if ($action === 'registration-context') {
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        $clientIp = (string) ($data['client_ip'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) ||
            filter_var($clientIp, FILTER_VALIDATE_IP) === false) {
            api_json(422, ['success' => false, 'message' => 'Invalid registration details.']);
        }
        if (!empty($_SESSION['user_id'])) {
            api_json(409, [
                'success' => false,
                'message' => 'Please sign out before creating another account.',
            ]);
        }

        api_enforce_rate_limit(
            'register-ip',
            $clientIp,
            10,
            3600,
            'Too many registration attempts. Please try again later.'
        );
        $emailVerified = hash_equals(
            (string) ($_SESSION['home_email_verified_email'] ?? ''),
            $email
        ) && (int) ($_SESSION['home_email_verified_until'] ?? 0) > time();

        api_json(200, array_merge(python_bridge_cookie_data(), [
            'success' => true,
            'email_verified' => $emailVerified,
        ]));
    }

    if ($action === 'login-rate-limit') {
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        $clientIp = (string) ($data['client_ip'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) ||
            filter_var($clientIp, FILTER_VALIDATE_IP) === false) {
            api_json(422, ['success' => false, 'message' => 'Invalid sign-in details.']);
        }
        api_enforce_rate_limit(
            'login-ip',
            $clientIp,
            60,
            900,
            'Too many sign-in attempts. Please wait before trying again.'
        );
        api_enforce_rate_limit(
            'login-ip-email',
            $clientIp . "\0" . $email,
            10,
            900,
            'Too many sign-in attempts for this account. Please wait before trying again.'
        );
        api_json(200, array_merge(python_bridge_cookie_data(), ['success' => true]));
    }

    if ($action === 'registration-created') {
        $userId = filter_var($data['user_id'] ?? null, FILTER_VALIDATE_INT);
        $email = strtolower(trim((string) ($data['email'] ?? '')));
        if ($userId === false || $userId < 1 ||
            !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            api_json(422, ['success' => false, 'message' => 'Invalid registration result.']);
        }
        if (!empty($_SESSION['user_id'])) {
            api_json(409, [
                'success' => false,
                'message' => 'Please sign out before creating another account.',
            ]);
        }

        $accountStmt = $pdo->prepare('
            SELECT id, first_name, last_name, email, role, is_active, email_verified_at
            FROM users
            WHERE id = :id AND email = :email
            LIMIT 1
        ');
        $accountStmt->execute([':id' => $userId, ':email' => $email]);
        $account = $accountStmt->fetch(PDO::FETCH_ASSOC);
        if (!$account || !(bool) $account['is_active'] || $account['role'] !== 'guest') {
            api_json(409, ['success' => false, 'message' => 'The new account could not be verified.']);
        }

        $emailVerified = hash_equals(
            (string) ($_SESSION['home_email_verified_email'] ?? ''),
            $email
        ) && (int) ($_SESSION['home_email_verified_until'] ?? 0) > time();
        session_regenerate_id(true);
        if ($emailVerified) {
            $verified = $pdo->prepare("
                UPDATE users
                SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP())
                WHERE id = :id
            ");
            $verified->execute([':id' => $userId]);
            $_SESSION['user_id'] = (int) $account['id'];
            $_SESSION['user_name'] = $account['first_name'] . ' ' . $account['last_name'];
            $_SESSION['user_email'] = $account['email'];
            $_SESSION['user_role'] = $account['role'];
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            unset(
                $_SESSION['home_email_verified_email'],
                $_SESSION['home_email_verified_until'],
                $_SESSION['home_email_account_exists'],
                $_SESSION['home_email_registration_user_id'],
                $_SESSION['home_email_registration_email']
            );
            api_json(201, array_merge(python_bridge_cookie_data(), [
                'success' => true,
                'message' => 'Account created. Your verified email is ready to use.',
                'email_verification_required' => false,
                'redirect' => '../../../pages/customer/dashboard/dashboard.html',
                'csrf_token' => $_SESSION['csrf_token'],
            ]));
        }

        unset(
            $_SESSION['home_email_verified_email'],
            $_SESSION['home_email_verified_until'],
            $_SESSION['home_email_account_exists']
        );
        $_SESSION['home_email_registration_user_id'] = (int) $account['id'];
        $_SESSION['home_email_registration_email'] = $account['email'];
        api_json(201, array_merge(python_bridge_cookie_data(), [
            'success' => true,
            'message' => 'Account created. Verify your email to finish setting it up.',
            'email_verification_required' => true,
            'redirect' => '../../../index.html',
            'csrf_token' => '',
        ]));
    }

    if ($action === 'login-created') {
        $userId = filter_var($data['user_id'] ?? null, FILTER_VALIDATE_INT);
        $remember = ($data['remember'] ?? false) === true;
        if ($userId === false || $userId < 1) {
            api_json(422, ['success' => false, 'message' => 'Invalid sign-in result.']);
        }
        $accountStmt = $pdo->prepare('
            SELECT id, first_name, last_name, email, role, is_active, email_verified_at
            FROM users
            WHERE id = :id
            LIMIT 1
        ');
        $accountStmt->execute([':id' => $userId]);
        $account = $accountStmt->fetch(PDO::FETCH_ASSOC);
        if (!$account || !(bool) $account['is_active'] ||
            ($account['role'] === 'guest' && $account['email_verified_at'] === null)) {
            api_json(403, [
                'success' => false,
                'message' => 'This account is no longer allowed to sign in.',
            ]);
        }

        api_json(200, array_merge(python_bridge_auth_session($account, $pdo, $remember), [
            'success' => true,
        ]));
    }

    api_json(422, ['success' => false, 'message' => 'Unsupported bridge action.']);
} catch (PDOException $exception) {
    api_database_error('Python Authentication Session Bridge', $exception);
}
