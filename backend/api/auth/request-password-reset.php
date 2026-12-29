<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/brevo-smtp.php';

api_require_method('POST');
$data = api_request_data();
api_reject_unknown_fields($data, ['email']);
$email = api_body_string($data, 'email');
$email = strtolower($email ?? '');

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 180) {
    api_json(422, ['success' => false, 'message' => 'Please enter a valid email address.']);
}

$fromEmail = getenv('TP_PASSWORD_RESET_FROM_EMAIL');
$otpKey = getenv('TP_PASSWORD_RESET_OTP_KEY');

if (!is_string($fromEmail) || !filter_var($fromEmail, FILTER_VALIDATE_EMAIL) ||
    !is_string($otpKey) || strlen($otpKey) < 64) {
    error_log('[Password Reset] Configure TP_PASSWORD_RESET_FROM_EMAIL and a 64-character TP_PASSWORD_RESET_OTP_KEY.');
    api_json(503, [
        'success' => false,
        'message' => 'Password recovery is not configured yet. Please contact support.',
    ]);
}

try {
    $pdo = api_database();
    $clientIp = api_client_ip();
    api_enforce_rate_limit(
        'password-reset-ip',
        $clientIp,
        10,
        3600,
        'Too many password recovery requests. Please wait before trying again.'
    );
    api_enforce_rate_limit(
        'password-reset-ip-email',
        $clientIp . "\0" . $email,
        3,
        3600,
        'Too many password recovery requests. Please wait before trying again.'
    );

    $pdo->beginTransaction();
    $userStmt = $pdo->prepare('
        SELECT id, email, first_name
        FROM users
        WHERE email = :email AND is_active = 1
        LIMIT 1
        FOR UPDATE
    ');
    $userStmt->execute([':email' => $email]);
    $user = $userStmt->fetch();
    $otp = null;

    if ($user) {
        $cooldownStmt = $pdo->prepare("
            SELECT COUNT(*)
            FROM password_reset_tokens
            WHERE user_id = :user_id
                AND created_at > CURRENT_TIMESTAMP - INTERVAL 1 MINUTE
        ");
        $cooldownStmt->execute([':user_id' => $user['id']]);

        if ((int) $cooldownStmt->fetchColumn() === 0) {
            $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $otpHash = hash_hmac('sha256', $otp, $otpKey);

            $deleteStmt = $pdo->prepare('DELETE FROM password_reset_tokens WHERE user_id = :user_id');
            $deleteStmt->execute([':user_id' => $user['id']]);
            $insertStmt = $pdo->prepare("
                INSERT INTO password_reset_tokens (user_id, code_hash, expires_at)
                VALUES (:user_id, :code_hash, UTC_TIMESTAMP() + INTERVAL 10 MINUTE)
            ");
            $insertStmt->execute([
                ':user_id' => $user['id'],
                ':code_hash' => $otpHash,
            ]);
        }
    }

    $pdo->commit();

    if ($user && $otp !== null) {
        $firstName = trim(str_replace(["\r", "\n"], ' ', (string) $user['first_name']));
        if ($firstName === '') {
            $firstName = 'there';
        }
        $safeFirstName = htmlspecialchars($firstName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $subject = "Password reset code | Trogon's Perch";
        $message = "Hello {$firstName},\n\n"
            . "We received a request to reset the password for your Trogon's Perch account.\n\n"
            . "Your verification code is: {$otp}\n\n"
            . "Enter this code on the password recovery page within 10 minutes. "
            . "You have up to 5 attempts to enter it. For your security, do not share this code with anyone.\n\n"
            . "If you did not request this code, you can safely ignore this email.";
        $htmlMessage = <<<HTML
<!doctype html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password reset code</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f5f7;font-family:Arial,Helvetica,sans-serif;color:#243244;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
        Your password reset code is inside. It expires in 10 minutes.
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f5f7;">
        <tr>
            <td align="center" style="padding:36px 16px;">
                <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e9ed;border-radius:12px;overflow:hidden;">
                    <tr>
                        <td style="height:5px;background-color:#c9a84c;font-size:0;line-height:0;">&nbsp;</td>
                    </tr>
                    <tr>
                        <td style="padding:28px 36px;background-color:#14281e;">
                            <div style="font-size:13px;font-weight:bold;letter-spacing:2px;color:#e3c66f;">TROGON'S PERCH</div>
                            <div style="padding-top:6px;font-size:12px;letter-spacing:1px;color:#d4dde5;">SIARGAO ISLAND SANCTUARY</div>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:36px 36px 12px;">
                            <h1 style="margin:0 0 20px;font-size:25px;line-height:1.3;color:#1f3d2e;">Reset your password</h1>
                            <p style="margin:0 0 14px;font-size:16px;line-height:1.6;">Hello {$safeFirstName},</p>
                            <p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#526170;">
                                We received a request to reset the password for your Trogon's Perch account. Use the verification code below to continue.
                            </p>
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef4f0;border:1px solid #dce8df;border-radius:8px;">
                                <tr>
                                    <td align="center" style="padding:22px 16px;">
                                        <div style="padding-bottom:8px;font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#687482;">YOUR VERIFICATION CODE</div>
                                        <div style="font-family:Consolas,'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#1f3d2e;">{$otp}</div>
                                    </td>
                                </tr>
                            </table>
                            <p style="margin:20px 0 0;font-size:14px;line-height:1.7;color:#526170;">
                                This code expires in <strong style="color:#243244;">10 minutes</strong>. You have up to <strong style="color:#243244;">5 attempts</strong> to enter it.
                            </p>
                            <p style="margin:18px 0 0;padding:14px 16px;border-left:3px solid #c9a84c;background-color:#f7f8f9;font-size:13px;line-height:1.6;color:#526170;">
                                For your security, never share this code. If you did not request a password reset, you can safely ignore this email.
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px 36px 30px;">
                            <div style="border-top:1px solid #e8ecef;padding-top:18px;font-size:12px;line-height:1.6;color:#7a8793;">
                                This is an automated security email from Trogon's Perch. Please do not reply.
                            </div>
                        </td>
                    </tr>
                </table>
                <div style="padding:18px 12px 0;font-size:11px;line-height:1.5;color:#87929c;text-align:center;">
                    Trogon's Perch · Siargao Island
                </div>
            </td>
        </tr>
    </table>
</body>
</html>
HTML;
        try {
            api_send_brevo_email($user['email'], $subject, $message, $htmlMessage);
        } catch (RuntimeException $exception) {
            error_log('[Password Reset] Brevo SMTP delivery failed for user ID '
                . $user['id'] . ': ' . $exception->getMessage());
            $revokeStmt = $pdo->prepare('DELETE FROM password_reset_tokens WHERE user_id = :user_id');
            $revokeStmt->execute([':user_id' => $user['id']]);
            $message = stripos($exception->getMessage(), 'Unauthorized IP address') !== false
                ? 'Brevo is blocking this computer\'s public IP. Add it to the authorized SMTP IPs in Brevo, then request a new code.'
                : 'The verification code could not be sent. Please try again later or contact support.';
            api_json(503, [
                'success' => false,
                'message' => $message,
            ]);
        }
    }

    api_json(200, [
        'success' => true,
        'message' => 'If an active account uses that email, a verification code will be sent. Check your inbox and spam folder.',
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Password Reset Request API', $exception);
}
