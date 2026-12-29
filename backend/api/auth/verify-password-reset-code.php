<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('POST');
$data = api_request_data();
api_reject_unknown_fields($data, ['email', 'code']);
api_require_fields($data, ['email', 'code']);

$email = strtolower(api_body_string($data, 'email') ?? '');
$code = api_body_string($data, 'code');
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 180) {
    api_json(422, ['success' => false, 'message' => 'Enter a valid email address and 6-digit code.']);
}
if (!is_string($code) || !preg_match('/\A[0-9]{6}\z/', $code)) {
    api_json(422, ['success' => false, 'message' => 'Enter the 6-digit code from your email.']);
}

$otpKey = getenv('TP_PASSWORD_RESET_OTP_KEY');
if (!is_string($otpKey) || strlen($otpKey) < 64) {
    error_log('[Password Reset] TP_PASSWORD_RESET_OTP_KEY is not configured.');
    api_json(503, ['success' => false, 'message' => 'Password recovery is not configured yet. Please contact support.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $tokenStmt = $pdo->prepare("
        SELECT reset_token.id, reset_token.code_hash
        FROM password_reset_tokens AS reset_token
        INNER JOIN users AS account ON account.id = reset_token.user_id
        WHERE account.email = :email
            AND account.is_active = 1
            AND reset_token.expires_at > UTC_TIMESTAMP()
            AND reset_token.used_at IS NULL
            AND reset_token.attempts < 5
        LIMIT 1
        FOR UPDATE
    ");
    $tokenStmt->execute([':email' => $email]);
    $resetToken = $tokenStmt->fetch();

    if (!$resetToken) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'The code is invalid or expired. Request a new code and try again.']);
    }

    $providedCodeHash = hash_hmac('sha256', $code, $otpKey);
    if (!hash_equals($resetToken['code_hash'], $providedCodeHash)) {
        $attemptStmt = $pdo->prepare("
            UPDATE password_reset_tokens
            SET attempts = attempts + 1,
                used_at = CASE WHEN attempts + 1 >= 5 THEN UTC_TIMESTAMP() ELSE used_at END
            WHERE id = :id
        ");
        $attemptStmt->execute([':id' => $resetToken['id']]);
        $pdo->commit();
        api_json(422, ['success' => false, 'message' => 'The code is incorrect or expired. Check it and try again.']);
    }

    $pdo->commit();
    api_json(200, ['success' => true, 'message' => 'Code verified. Create a new password.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Password Reset Code Verification API', $exception);
}
