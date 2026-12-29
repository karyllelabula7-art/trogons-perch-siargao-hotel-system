<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/brevo-smtp.php';

api_start_session();

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
    $isAuthenticated = !empty($_SESSION['user_id']);
    if ($isAuthenticated) {
        try {
            $accountStmt = api_database()->prepare('
                SELECT email, role, is_active, email_verified_at
                FROM users
                WHERE id = :user_id
                LIMIT 1
            ');
            $accountStmt->execute([':user_id' => $_SESSION['user_id']]);
            $sessionAccount = $accountStmt->fetch(PDO::FETCH_ASSOC);
        } catch (PDOException $exception) {
            api_database_error('Home Email Verification Status', $exception);
        }

        if (!$sessionAccount || !(bool) $sessionAccount['is_active']) {
            $_SESSION = [];
            $isAuthenticated = false;
        } elseif (
            $sessionAccount['role'] === 'guest' &&
            $sessionAccount['email_verified_at'] === null
        ) {
            $_SESSION['user_email'] = $sessionAccount['email'];
            unset(
                $_SESSION['home_email_verified_email'],
                $_SESSION['home_email_verified_until'],
                $_SESSION['home_email_account_exists']
            );
            $isAuthenticated = false;
        }
    }
    $verifiedUntil = (int) ($_SESSION['home_email_verified_until'] ?? 0);
    $isVerified = !$isAuthenticated &&
        $verifiedUntil > time() &&
        is_string($_SESSION['home_email_verified_email'] ?? null);
    $registrationEmail = $_SESSION['home_email_registration_email'] ?? null;
    $registrationPending = !$isAuthenticated &&
        (int) ($_SESSION['home_email_registration_user_id'] ?? 0) > 0 &&
        is_string($registrationEmail) &&
        filter_var($registrationEmail, FILTER_VALIDATE_EMAIL) !== false;
    $registrationCodeSent = $registrationPending &&
        hash_equals((string) ($_SESSION['home_email_otp_email'] ?? ''), $registrationEmail);

    if (!$isVerified && !$isAuthenticated) {
        unset(
            $_SESSION['home_email_verified_email'],
            $_SESSION['home_email_verified_until'],
            $_SESSION['home_email_account_exists']
        );
    }

    api_json(200, [
        'success' => true,
        'authenticated' => $isAuthenticated,
        'verified' => $isAuthenticated || $isVerified,
        'account_exists' => $isVerified
            ? (bool) ($_SESSION['home_email_account_exists'] ?? false)
            : null,
        'registration_pending' => $registrationPending,
        'registration_email' => $registrationPending ? $registrationEmail : null,
        'registration_code_sent' => $registrationCodeSent,
    ]);
}

api_require_method('POST');
$data = api_request_data();
api_reject_unknown_fields($data, ['action', 'email', 'code']);
$action = api_body_string($data, 'action');

$otpKey = getenv('TP_PASSWORD_RESET_OTP_KEY');
if (!is_string($otpKey) || strlen($otpKey) < 64) {
    error_log('[Home Email Verification] TP_PASSWORD_RESET_OTP_KEY is not configured.');
    api_json(503, [
        'success' => false,
        'message' => 'Email verification is not configured yet. Please contact support.',
    ]);
}

if ($action === 'send') {
    $email = strtolower(api_body_string($data, 'email') ?? '');
    if (strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        api_json(422, ['success' => false, 'message' => 'Enter a valid email address.']);
    }

    $fromEmail = getenv('TP_PASSWORD_RESET_FROM_EMAIL');
    if (!is_string($fromEmail) || !filter_var($fromEmail, FILTER_VALIDATE_EMAIL)) {
        error_log('[Home Email Verification] TP_PASSWORD_RESET_FROM_EMAIL is not configured.');
        api_json(503, [
            'success' => false,
            'message' => 'Email verification is temporarily unavailable. Please try again later.',
        ]);
    }

    $clientIp = api_client_ip();
    $emailHash = hash_hmac('sha256', $email, $otpKey);
    $ipHash = hash_hmac('sha256', $clientIp, $otpKey);
    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $codeHash = hash_hmac('sha256', $email . "\0" . $code, $otpKey);

    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $pdo->exec("
            DELETE FROM home_email_verification_requests
            WHERE requested_at < UTC_TIMESTAMP() - INTERVAL 1 DAY
        ");
        $pdo->exec("
            DELETE FROM home_email_verification_codes
            WHERE expires_at < UTC_TIMESTAMP() - INTERVAL 1 DAY
        ");

        $emailRate = $pdo->prepare("
            SELECT COUNT(*)
            FROM home_email_verification_requests
            WHERE email_hash = :email_hash
                AND requested_at >= UTC_TIMESTAMP() - INTERVAL 1 MINUTE
        ");
        $emailRate->execute([':email_hash' => $emailHash]);
        $ipRate = $pdo->prepare("
            SELECT COUNT(*)
            FROM home_email_verification_requests
            WHERE ip_hash = :ip_hash
                AND requested_at >= UTC_TIMESTAMP() - INTERVAL 15 MINUTE
        ");
        $ipRate->execute([':ip_hash' => $ipHash]);
        if ((int) $emailRate->fetchColumn() > 0 || (int) $ipRate->fetchColumn() >= 5) {
            $pdo->rollBack();
            api_json(429, [
                'success' => false,
                'message' => 'Please wait before requesting another code.',
            ]);
        }

        $requestStmt = $pdo->prepare("
            INSERT INTO home_email_verification_requests (email_hash, ip_hash, requested_at)
            VALUES (:email_hash, :ip_hash, UTC_TIMESTAMP())
        ");
        $requestStmt->execute([
            ':email_hash' => $emailHash,
            ':ip_hash' => $ipHash,
        ]);

        $saveCode = $pdo->prepare("
            INSERT INTO home_email_verification_codes
                (email, code_hash, attempts, sent_at, expires_at, verified_at)
            VALUES
                (:email, :code_hash, 0, UTC_TIMESTAMP(), UTC_TIMESTAMP() + INTERVAL 10 MINUTE, NULL)
            ON DUPLICATE KEY UPDATE
                code_hash = VALUES(code_hash),
                attempts = 0,
                sent_at = UTC_TIMESTAMP(),
                expires_at = UTC_TIMESTAMP() + INTERVAL 10 MINUTE,
                verified_at = NULL
        ");
        $saveCode->execute([
            ':email' => $email,
            ':code_hash' => $codeHash,
        ]);
        $pdo->commit();

        unset(
            $_SESSION['home_email_verified_email'],
            $_SESSION['home_email_verified_until'],
            $_SESSION['home_email_account_exists']
        );
        $_SESSION['home_email_otp_email'] = $email;

        $isRegistrationVerification =
            (int) ($_SESSION['home_email_registration_user_id'] ?? 0) > 0 &&
            hash_equals((string) ($_SESSION['home_email_registration_email'] ?? ''), $email);
        $subject = $isRegistrationVerification
            ? "Verify your Trogon's Perch account"
            : "Your Trogon's Perch verification code";
        $emailHeading = $isRegistrationVerification ? 'Complete your account' : 'Verify your email';
        $emailInstruction = $isRegistrationVerification
            ? 'Enter this code to verify your email and finish creating your Trogon\'s Perch account.'
            : 'Enter this code to continue to the Trogon\'s Perch homepage.';
        $message = "Your Trogon's Perch email verification code is {$code}.\n\n"
            . $emailInstruction . "\n\n"
            . "This code expires in 10 minutes and can be used up to 5 times. "
            . "Do not share this code with anyone. If you did not request it, you can ignore this email.";
        $safeCode = htmlspecialchars($code, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeEmailHeading = htmlspecialchars($emailHeading, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeEmailInstruction = htmlspecialchars($emailInstruction, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $htmlMessage = <<<HTML
<!doctype html>
<html lang="en">
<body style="margin:0;padding:32px;background:#f3f5f7;font-family:Arial,Helvetica,sans-serif;color:#243244;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e9ed;border-radius:12px;">
    <tr><td style="padding:24px 28px;background:#14281e;color:#e3c66f;font-weight:bold;letter-spacing:2px;">TROGON'S PERCH</td></tr>
    <tr><td style="padding:28px;">
      <h1 style="margin:0 0 12px;color:#1f3d2e;font-size:23px;">{$safeEmailHeading}</h1>
      <p style="font-size:15px;line-height:1.6;color:#526170;">{$safeEmailInstruction}</p>
      <p style="margin:24px 0;padding:20px;text-align:center;background:#eef4f0;border-radius:8px;font-family:Consolas,'Courier New',monospace;font-size:32px;font-weight:bold;letter-spacing:8px;color:#1f3d2e;">{$safeCode}</p>
      <p style="font-size:13px;line-height:1.6;color:#526170;">The code expires in 10 minutes. Never share it with anyone. If you did not request it, you can ignore this email.</p>
    </td></tr>
  </table>
</body>
</html>
HTML;

        try {
            api_send_brevo_email($email, $subject, $message, $htmlMessage);
        } catch (RuntimeException $exception) {
            error_log('[Home Email Verification] Brevo SMTP delivery failed: ' . $exception->getMessage());
            $revoke = $pdo->prepare("
                DELETE FROM home_email_verification_codes
                WHERE email = :email AND code_hash = :code_hash
            ");
            $revoke->execute([':email' => $email, ':code_hash' => $codeHash]);
            unset($_SESSION['home_email_otp_email']);
            $deliveryMessage = stripos($exception->getMessage(), 'Unauthorized IP address') !== false
                ? 'Brevo rejected this server’s public IP. Add the current public IP to Brevo SMTP Authorized IPs, then request a new code.'
                : 'The verification code could not be sent. Please try again later.';
            api_json(503, [
                'success' => false,
                'message' => $deliveryMessage,
            ]);
        }

        api_json(200, [
            'success' => true,
            'message' => 'If this address can receive email, a verification code is on its way.',
        ]);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Home Email Verification API', $exception);
    }
}

if ($action === 'verify') {
    $email = strtolower(api_body_string($data, 'email') ?? '');
    $code = api_body_string($data, 'code');
    if (strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        !is_string($code) || !preg_match('/\A[0-9]{6}\z/', $code)) {
        api_json(422, ['success' => false, 'message' => 'Enter the valid email and 6-digit code.']);
    }
    if (!hash_equals((string) ($_SESSION['home_email_otp_email'] ?? ''), $email)) {
        api_json(422, ['success' => false, 'message' => 'The code is invalid or expired. Request a new code.']);
    }

    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $codeStmt = $pdo->prepare("
            SELECT code_hash, attempts
            FROM home_email_verification_codes
            WHERE email = :email
                AND expires_at > UTC_TIMESTAMP()
                AND verified_at IS NULL
                AND attempts < 5
            LIMIT 1
            FOR UPDATE
        ");
        $codeStmt->execute([':email' => $email]);
        $storedCode = $codeStmt->fetch();
        if (!$storedCode) {
            $pdo->rollBack();
            api_json(422, ['success' => false, 'message' => 'The code is invalid or expired. Request a new code.']);
        }

        $providedHash = hash_hmac('sha256', $email . "\0" . $code, $otpKey);
        if (!hash_equals((string) $storedCode['code_hash'], $providedHash)) {
            $attemptStmt = $pdo->prepare("
                UPDATE home_email_verification_codes
                SET attempts = attempts + 1
                WHERE email = :email
            ");
            $attemptStmt->execute([':email' => $email]);
            $pdo->commit();
            api_json(422, ['success' => false, 'message' => 'The code is incorrect or expired. Check it and try again.']);
        }

        $accountStmt = $pdo->prepare("
            SELECT id, first_name, last_name, email, role
            FROM users
            WHERE email = :email AND is_active = 1
            LIMIT 1
        ");
        $accountStmt->execute([':email' => $email]);
        $account = $accountStmt->fetch(PDO::FETCH_ASSOC);
        $accountExists = is_array($account);
        $alreadyAuthenticated = $accountExists &&
            (int) ($_SESSION['user_id'] ?? 0) === (int) $account['id'];
        $newlyRegistered = $accountExists &&
            (int) ($_SESSION['home_email_registration_user_id'] ?? 0) === (int) $account['id'] &&
            hash_equals((string) ($_SESSION['home_email_registration_email'] ?? ''), $email);
        if ($accountExists) {
            $verifyAccount = $pdo->prepare("
                UPDATE users
                SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP())
                WHERE id = :user_id
            ");
            $verifyAccount->execute([':user_id' => $account['id']]);
        }
        $verifiedStmt = $pdo->prepare("
            UPDATE home_email_verification_codes
            SET verified_at = UTC_TIMESTAMP()
            WHERE email = :email
        ");
        $verifiedStmt->execute([':email' => $email]);
        $pdo->commit();

        $_SESSION['home_email_verified_email'] = $email;
        $_SESSION['home_email_verified_until'] = time() + 3600;
        $_SESSION['home_email_account_exists'] = $accountExists;
        unset($_SESSION['home_email_otp_email']);
        if ($newlyRegistered) {
            session_regenerate_id(true);
            $_SESSION['user_id'] = (int) $account['id'];
            $_SESSION['user_name'] = $account['first_name'] . ' ' . $account['last_name'];
            $_SESSION['user_email'] = $account['email'];
            $_SESSION['user_role'] = $account['role'];
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
            unset(
                $_SESSION['home_email_registration_user_id'],
                $_SESSION['home_email_registration_email']
            );
        }

        api_json(200, [
            'success' => true,
            'message' => 'Your email has been verified.',
            'account_exists' => $accountExists,
            'newly_registered' => $newlyRegistered,
            'already_authenticated' => $alreadyAuthenticated,
        ]);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Home Email Verification API', $exception);
    }
}

api_json(422, ['success' => false, 'message' => 'Unsupported email verification action.']);
