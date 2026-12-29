<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PUT'], true)) {
    header('Allow: GET, PUT');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$user = api_require_role('guest');

if ($method === 'GET') {
    try {
        $stmt = api_database()->prepare('
            SELECT first_name, last_name, email, phone, profile_image_url, created_at
            FROM users
            WHERE id = :id AND role = "guest" AND is_active = 1
            LIMIT 1
        ');
        $stmt->execute([':id' => $user['id']]);
        $profile = $stmt->fetch();
        if (!$profile) {
            api_json(404, ['success' => false, 'message' => 'Guest profile not found.']);
        }

        $profile['phone'] = $profile['phone'] ?? '';
        $profile['member_since'] = date('F Y', strtotime($profile['created_at']));
        $profile['initials'] = strtoupper(
            mb_substr($profile['first_name'], 0, 1) . mb_substr($profile['last_name'], 0, 1)
        );
        api_json(200, ['success' => true, 'profile' => $profile]);
    } catch (PDOException $exception) {
        api_database_error('Customer Profile API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
api_reject_unknown_fields($data, ['first_name', 'last_name', 'email', 'phone']);
api_require_fields($data, ['first_name', 'last_name', 'email', 'phone']);
$firstName = api_body_string($data, 'first_name');
$lastName = api_body_string($data, 'last_name');
$email = strtolower((string) api_body_string($data, 'email'));
$phone = api_body_string($data, 'phone', false);

if (mb_strlen($firstName) > 80 || mb_strlen($lastName) > 80 ||
    mb_strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL) ||
    ($phone !== null && mb_strlen($phone) > 30)) {
    api_json(422, ['success' => false, 'message' => 'Check the name, email, and phone values and try again.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $currentStmt = $pdo->prepare('
        SELECT email, email_verified_at
        FROM users
        WHERE id = :id AND role = "guest" AND is_active = 1
        LIMIT 1
        FOR UPDATE
    ');
    $currentStmt->execute([':id' => $user['id']]);
    $current = $currentStmt->fetch(PDO::FETCH_ASSOC);
    if (!$current) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Guest profile not found.']);
    }
    $emailChanged = strtolower((string) $current['email']) !== $email;

    $stmt = $pdo->prepare('
        UPDATE users
        SET first_name = :first_name, last_name = :last_name, email = :email,
            email_verified_at = :email_verified_at, phone = :phone
        WHERE id = :id AND role = "guest" AND is_active = 1
    ');
    $stmt->execute([
        ':first_name' => $firstName,
        ':last_name' => $lastName,
        ':email' => $email,
        ':email_verified_at' => $emailChanged ? null : $current['email_verified_at'],
        ':phone' => $phone,
        ':id' => $user['id'],
    ]);
    if ($emailChanged) {
        $pdo->prepare('DELETE FROM remember_tokens WHERE user_id = :user_id')
            ->execute([':user_id' => $user['id']]);
    }
    api_audit($pdo, $user['id'], 'update', 'customer_profile', (string) $user['id'], [
        'fields' => ['first_name', 'last_name', 'email', 'phone'],
    ]);
    $pdo->commit();
    if ($emailChanged) {
        $_SESSION['user_email'] = $email;
        unset(
            $_SESSION['home_email_verified_email'],
            $_SESSION['home_email_verified_until'],
            $_SESSION['home_email_account_exists']
        );
    }

    api_json(200, [
        'success' => true,
        'message' => $emailChanged
            ? 'Profile updated. Verify your new email address before using your guest account.'
            : 'Your profile has been updated.',
        'profile' => [
            'first_name' => $firstName,
            'last_name' => $lastName,
            'name' => $firstName . ' ' . $lastName,
            'email' => $email,
            'phone' => $phone ?? '',
            'initials' => strtoupper(mb_substr($firstName, 0, 1) . mb_substr($lastName, 0, 1)),
        ],
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($exception->getCode() === '23000') {
        api_json(409, ['success' => false, 'message' => 'An account already uses that email address.']);
    }
    api_database_error('Customer Profile Update API', $exception);
}
