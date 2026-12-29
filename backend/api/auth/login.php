<?php
/**
 * POST /backend/api/auth/login.php
 * Authenticates an existing user.
 *
 * Expected JSON body:
 *   { email, password, remember? }
 *
 * Returns JSON:
 *   { success: bool, message: string, [redirect: string, user: object] }
 */

header('Content-Type: application/json');

// Handle CORS preflight
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ── Only allow POST ──────────────────────────────────────────
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'message' => 'Method not allowed.']);
    exit;
}

// ── Load DB Connection ───────────────────────────────────────
require_once __DIR__ . '/../shared/http.php';

// ── Parse JSON Body ──────────────────────────────────────────
$raw = file_get_contents('php://input');
$data = json_decode($raw, true);

if (!$data) {
    $data = $_POST;
}

// ── Helper: send JSON response ───────────────────────────────
function respond(bool $success, string $message, int $code = 200, array $extra = []): void
{
    http_response_code($code);
    echo json_encode(array_merge(['success' => $success, 'message' => $message], $extra));
    exit;
}

// ── Validate Inputs ──────────────────────────────────────────
$email = trim(strtolower($data['email'] ?? ''));
$password = $data['password'] ?? '';
$remember = !empty($data['remember']);

if (!$email || !$password) {
    respond(false, 'Please enter your email and password.', 422);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(false, 'Please enter a valid email address.', 422);
}

// ── Database Lookup ──────────────────────────────────────────
try {
    $clientIp = api_client_ip();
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

    $pdo = Database::getConnection();

    $stmt = $pdo->prepare('
        SELECT id, first_name, last_name, email, email_verified_at,
            phone, password_hash, role, is_active
        FROM users
        WHERE email = :email
        LIMIT 1
    ');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    // Generic error — don't reveal whether email exists
    if (!$user || !password_verify($password, $user['password_hash'])) {
        respond(false, 'Incorrect email or password. Please try again.', 401);
    }

    // Banned / inactive check
    if (!$user['is_active']) {
        respond(false, 'Your account has been suspended. Please contact support.', 403);
    }

    if ($user['role'] === 'guest' && $user['email_verified_at'] === null) {
        respond(
            false,
            'Please verify your email before signing in. Return to the homepage to request a verification code.',
            403
        );
    }

    // ── Start Session ────────────────────────────────────────
    api_start_session();
    session_regenerate_id(true);

    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['user_name'] = $user['first_name'] . ' ' . $user['last_name'];
    $_SESSION['user_email'] = $user['email'];
    $_SESSION['user_role'] = $user['role'];
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

    if ($remember) {
        api_issue_remember_cookie($pdo, (int) $user['id']);
    } else {
        api_revoke_remember_cookie($pdo);
    }

    $redirect = $user['role'] === 'admin'
        ? '../../../pages/admin/dashboard/dashboard.html'
        : '../../../index.html';

    respond(true, 'Welcome back, ' . htmlspecialchars($user['first_name']) . '!', 200, [
        'redirect' => $redirect,
        'user' => [
            'id' => (int) $user['id'],
            'name' => $user['first_name'] . ' ' . $user['last_name'],
            'email' => $user['email'],
            'role' => $user['role'],
        ],
        'csrf_token' => $_SESSION['csrf_token'],
    ]);

} catch (PDOException $e) {
    error_log('[Login Error] ' . $e->getMessage());
    respond(false, 'Login failed. Please try again later.', 500);
}
