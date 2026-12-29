<?php
/**
 * POST /backend/api/auth/register.php
 * Registers a new guest account.
 *
 * Expected JSON body:
 *   { first_name, last_name, email, phone, password, confirm_password }
 *
 * Returns JSON:
 *   { success: bool, message: string, [redirect: string] }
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

// Fallback to $_POST if form-encoded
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

// ── Sanitize & Validate ──────────────────────────────────────
$firstName = trim($data['first_name'] ?? '');
$lastName = trim($data['last_name'] ?? '');
$email = trim(strtolower($data['email'] ?? ''));
$phone = trim($data['phone'] ?? '');
$password = $data['password'] ?? '';
$confirmPassword = $data['confirm_password'] ?? '';

// Required fields
if (!$firstName || !$lastName || !$email || !$password || !$confirmPassword) {
    respond(false, 'Please fill in all required fields.', 422);
}

// Name length
if (mb_strlen($firstName) > 80 || mb_strlen($lastName) > 80) {
    respond(false, 'Name must not exceed 80 characters.', 422);
}

// Valid email
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond(false, 'Please enter a valid email address.', 422);
}

// Password length
if (mb_strlen($password) < 8) {
    respond(false, 'Password must be at least 8 characters.', 422);
}

// Password match
if ($password !== $confirmPassword) {
    respond(false, 'Passwords do not match.', 422);
}

// Phone optional — basic format check if provided
if ($phone && !preg_match('/^[\+0-9\s\-\(\)]{7,20}$/', $phone)) {
    respond(false, 'Please enter a valid phone number.', 422);
}

// ── Database Operations ──────────────────────────────────────
try {
    api_start_session();
    if (!empty($_SESSION['user_id'])) {
        respond(false, 'Please sign out before creating another account.', 409);
    }

    api_enforce_rate_limit(
        'register-ip',
        api_client_ip(),
        10,
        3600,
        'Too many registration attempts. Please try again later.'
    );

    $emailAlreadyVerified =
        hash_equals((string) ($_SESSION['home_email_verified_email'] ?? ''), $email) &&
        (int) ($_SESSION['home_email_verified_until'] ?? 0) > time();
    $pdo = Database::getConnection();

    // Check for duplicate email
    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);

    if ($stmt->fetch()) {
        respond(false, 'An account with this email already exists. Please sign in instead.', 409);
    }

    // Hash password with bcrypt (cost 12)
    $passwordHash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    $emailVerifiedAt = $emailAlreadyVerified ? gmdate('Y-m-d H:i:s') : null;

    // Insert new user
    $insert = $pdo->prepare('
        INSERT INTO users
            (first_name, last_name, email, email_verified_at, phone, password_hash, role)
        VALUES
            (:first_name, :last_name, :email, :email_verified_at, :phone, :password_hash, "guest")
    ');

    $insert->execute([
        ':first_name' => $firstName,
        ':last_name' => $lastName,
        ':email' => $email,
        ':email_verified_at' => $emailVerifiedAt,
        ':phone' => $phone ?: null,
        ':password_hash' => $passwordHash,
    ]);

    $newUserId = (int) $pdo->lastInsertId();

    session_regenerate_id(true);
    if ($emailAlreadyVerified) {
        $_SESSION['user_id'] = $newUserId;
        $_SESSION['user_name'] = $firstName . ' ' . $lastName;
        $_SESSION['user_email'] = $email;
        $_SESSION['user_role'] = 'guest';
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        unset(
            $_SESSION['home_email_registration_user_id'],
            $_SESSION['home_email_registration_email']
        );

        respond(true, 'Account created. Your verified email is ready to use.', 201, [
            'email_verification_required' => false,
            'redirect' => '../../../pages/customer/dashboard/dashboard.html',
            'csrf_token' => $_SESSION['csrf_token'],
        ]);
    }

    unset(
        $_SESSION['home_email_verified_email'],
        $_SESSION['home_email_verified_until'],
        $_SESSION['home_email_account_exists']
    );
    $_SESSION['home_email_registration_user_id'] = $newUserId;
    $_SESSION['home_email_registration_email'] = $email;

    respond(true, 'Account created. Verify your email to finish setting it up.', 201, [
        'email_verification_required' => true,
        'redirect' => '../../../index.html',
    ]);

} catch (PDOException $e) {
    error_log('[Register Error] ' . $e->getMessage());
    respond(false, 'Registration failed. Please try again later.', 500);
}
