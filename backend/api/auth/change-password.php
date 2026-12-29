<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('POST');
$user = api_require_role('guest');
api_start_session();

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
api_reject_unknown_fields($data, ['current_password', 'new_password', 'confirm_password']);
api_require_fields($data, ['current_password', 'new_password', 'confirm_password']);
$currentPassword = $data['current_password'];
$newPassword = $data['new_password'];
$confirmPassword = $data['confirm_password'];
if (!is_string($currentPassword) || !is_string($newPassword) || !is_string($confirmPassword)) {
    api_json(422, ['success' => false, 'message' => 'Password fields must be strings.']);
}
if (strlen($newPassword) < 8 || strlen($newPassword) > 72) {
    api_json(422, ['success' => false, 'message' => 'New password must be between 8 and 72 characters.']);
}
if (!hash_equals($newPassword, $confirmPassword)) {
    api_json(422, ['success' => false, 'message' => 'New passwords do not match.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $passwordStmt = $pdo->prepare('
        SELECT password_hash
        FROM users
        WHERE id = :user_id AND is_active = 1
        FOR UPDATE
    ');
    $passwordStmt->execute([':user_id' => $user['id']]);
    $passwordHash = $passwordStmt->fetchColumn();

    if (!is_string($passwordHash) || !password_verify($currentPassword, $passwordHash)) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'Your current password is incorrect.']);
    }

    $newPasswordHash = password_hash($newPassword, PASSWORD_DEFAULT);
    if ($newPasswordHash === false) {
        $pdo->rollBack();
        error_log('[Change Password] Password hashing failed for user ID ' . $user['id'] . '.');
        api_json(500, ['success' => false, 'message' => 'The password could not be updated. Please try again.']);
    }

    $updateStmt = $pdo->prepare('
        UPDATE users
        SET password_hash = :password_hash
        WHERE id = :user_id AND is_active = 1
    ');
    $updateStmt->execute([
        ':password_hash' => $newPasswordHash,
        ':user_id' => $user['id'],
    ]);
    $pdo->prepare('DELETE FROM remember_tokens WHERE user_id = :user_id')
        ->execute([':user_id' => $user['id']]);
    $pdo->commit();
    api_clear_remember_cookie();

    api_json(200, ['success' => true, 'message' => 'Your password has been updated.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Change Password API', $exception);
}
