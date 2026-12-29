<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('POST');
$data = api_request_data();
api_reject_unknown_fields($data, ['id_token', 'provider', 'photo_url']);
$idToken = api_body_string($data, 'id_token');
$provider = api_body_string($data, 'provider');

if (strlen($idToken) > 8192) {
    api_json(422, ['success' => false, 'message' => 'The social sign-in token is invalid.']);
}
if (!in_array($provider, ['google.com', 'facebook.com'], true)) {
    api_json(422, ['success' => false, 'message' => 'Unsupported sign-in provider.']);
}

$apiKey = getenv('FIREBASE_WEB_API_KEY');
if (!is_string($apiKey) || trim($apiKey) === '') {
    error_log('[Firebase sign-in] FIREBASE_WEB_API_KEY is not configured.');
    api_json(503, ['success' => false, 'message' => 'Social sign-in is not configured yet.']);
}

if (!function_exists('curl_init')) {
    error_log('[Firebase sign-in] PHP cURL extension is unavailable.');
    api_json(503, ['success' => false, 'message' => 'Social sign-in is temporarily unavailable.']);
}

$curl = curl_init(
    'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' . rawurlencode($apiKey)
);
curl_setopt_array($curl, [
    CURLOPT_POST => true,
    CURLOPT_POSTFIELDS => json_encode(['idToken' => $idToken]),
    CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 12,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
]);
$firebaseResponse = curl_exec($curl);
$firebaseStatus = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
$curlError = curl_error($curl);
curl_close($curl);

if (!is_string($firebaseResponse)) {
    error_log('[Firebase sign-in] Identity verification request failed: ' . $curlError);
    api_json(502, ['success' => false, 'message' => 'Could not verify the sign-in with Firebase. Please try again.']);
}

$firebaseResult = json_decode($firebaseResponse, true);
if ($firebaseStatus < 200 || $firebaseStatus >= 300) {
    if ($firebaseStatus >= 500 || $firebaseStatus === 429) {
        error_log('[Firebase sign-in] Identity verification returned HTTP ' . $firebaseStatus . '.');
        api_json(502, ['success' => false, 'message' => 'Firebase sign-in is temporarily unavailable. Please try again.']);
    }
    api_json(401, ['success' => false, 'message' => 'The social sign-in could not be verified. Please try again.']);
}

$firebaseUser = $firebaseResult['users'][0] ?? null;
if (!is_array($firebaseUser)) {
    api_json(401, ['success' => false, 'message' => 'The social sign-in could not be verified. Please try again.']);
}

$providerIds = array_column($firebaseUser['providerUserInfo'] ?? [], 'providerId');
$firebaseUid = $firebaseUser['localId'] ?? null;
$email = strtolower(trim((string) ($firebaseUser['email'] ?? '')));
$emailVerified = $provider === 'facebook.com' ||
    ($firebaseUser['emailVerified'] ?? false) === true;
if (
    !is_string($firebaseUid) || $firebaseUid === '' ||
    !in_array($provider, $providerIds, true) ||
    !filter_var($email, FILTER_VALIDATE_EMAIL)
) {
    api_json(403, [
        'success' => false,
        'message' => 'The selected sign-in provider must provide a valid email address.',
    ]);
}
if ($provider === 'google.com' && ($firebaseUser['emailVerified'] ?? false) !== true) {
    api_json(403, [
        'success' => false,
        'message' => 'Verify your Google account email, then try signing in again.',
    ]);
}

$displayName = trim((string) ($firebaseUser['displayName'] ?? ''));
if ($displayName === '') {
    $displayName = strstr($email, '@', true) ?: 'Guest';
}
$nameParts = preg_split('/\s+/', $displayName, 2) ?: [];
$firstName = mb_substr(trim($nameParts[0] ?? ''), 0, 80);
$lastName = mb_substr(trim($nameParts[1] ?? ''), 0, 80);
if ($firstName === '') {
    $firstName = 'Guest';
}
if ($lastName === '') {
    $lastName = 'User';
}

$profileImageUrl = null;
$photoCandidates = [];
if (is_string($firebaseUser['photoUrl'] ?? null)) {
    $photoCandidates[] = $firebaseUser['photoUrl'];
}
foreach ($firebaseUser['providerUserInfo'] ?? [] as $providerInfo) {
    if (
        is_array($providerInfo) &&
        ($providerInfo['providerId'] ?? null) === $provider &&
        is_string($providerInfo['photoUrl'] ?? null)
    ) {
        $photoCandidates[] = $providerInfo['photoUrl'];
    }
}
if (is_string($data['photo_url'] ?? null)) {
    $photoCandidates[] = $data['photo_url'];
}

$allowedPhotoHosts = $provider === 'google.com'
    ? ['lh3.googleusercontent.com', 'lh4.googleusercontent.com', 'lh5.googleusercontent.com', 'lh6.googleusercontent.com']
    : ['graph.facebook.com', 'platform-lookaside.fbsbx.com'];
foreach ($photoCandidates as $photoUrl) {
    if ($photoUrl === '' || strlen($photoUrl) > 2048) {
        continue;
    }
    $photoParts = parse_url($photoUrl);
    $photoHost = is_array($photoParts) ? strtolower((string) ($photoParts['host'] ?? '')) : '';
    if (
        is_array($photoParts) &&
        strtolower((string) ($photoParts['scheme'] ?? '')) === 'https' &&
        $photoHost !== '' &&
        in_array($photoHost, $allowedPhotoHosts, true) &&
        !isset($photoParts['user']) &&
        !isset($photoParts['pass'])
    ) {
        $profileImageUrl = $photoUrl;
        break;
    }
}

$pdo = null;
try {
    $pdo = api_database();
    $pdo->beginTransaction();

    $identity = $pdo->prepare('
        SELECT u.id, u.first_name, u.last_name, u.email, u.profile_image_url, u.role, u.is_active
        FROM user_auth_identities i
        INNER JOIN users u ON u.id = i.user_id
        WHERE i.provider = :provider AND i.provider_uid = :provider_uid
        LIMIT 1
        FOR UPDATE
    ');
    $identity->execute([':provider' => 'firebase', ':provider_uid' => $firebaseUid]);
    $user = $identity->fetch();

    if (!$user) {
        $existingEmail = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1 FOR UPDATE');
        $existingEmail->execute([':email' => $email]);
        if ($existingEmail->fetch()) {
            $pdo->rollBack();
            api_json(409, [
                'success' => false,
                'message' => 'An account already uses this email. Sign in with that account first; automatic account linking is not enabled.',
            ]);
        }

        $passwordHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
        $createUser = $pdo->prepare('
            INSERT INTO users
                (first_name, last_name, email, profile_image_url, email_verified_at, password_hash, role)
            VALUES
                (:first_name, :last_name, :email, :profile_image_url, :email_verified_at, :password_hash, "guest")
        ');
        $createUser->execute([
            ':first_name' => $firstName,
            ':last_name' => $lastName,
            ':email' => $email,
            ':profile_image_url' => $profileImageUrl,
            ':email_verified_at' => $emailVerified ? gmdate('Y-m-d H:i:s') : null,
            ':password_hash' => $passwordHash,
        ]);
        $userId = (int) $pdo->lastInsertId();

        $createIdentity = $pdo->prepare('
            INSERT INTO user_auth_identities (user_id, provider, provider_uid)
            VALUES (:user_id, :provider, :provider_uid)
        ');
        $createIdentity->execute([
            ':user_id' => $userId,
            ':provider' => 'firebase',
            ':provider_uid' => $firebaseUid,
        ]);

        $user = [
            'id' => $userId,
            'first_name' => $firstName,
            'last_name' => $lastName,
            'email' => $email,
            'profile_image_url' => $profileImageUrl,
            'role' => 'guest',
            'is_active' => 1,
        ];
    }

    if (!(bool) $user['is_active']) {
        $pdo->rollBack();
        api_json(403, ['success' => false, 'message' => 'Your account has been suspended. Please contact support.']);
    }
    if ($user['role'] !== 'guest') {
        $pdo->rollBack();
        api_json(403, ['success' => false, 'message' => 'Social sign-in is only available for guest accounts.']);
    }
    if ($emailVerified) {
        $markEmailVerified = $pdo->prepare("
            UPDATE users
            SET email_verified_at = COALESCE(email_verified_at, UTC_TIMESTAMP())
            WHERE id = :user_id
        ");
        $markEmailVerified->execute([':user_id' => $user['id']]);
    }
    if ($profileImageUrl !== null && $profileImageUrl !== ($user['profile_image_url'] ?? null)) {
        $updateProfileImage = $pdo->prepare('
            UPDATE users
            SET profile_image_url = :profile_image_url
            WHERE id = :user_id
        ');
        $updateProfileImage->execute([
            ':profile_image_url' => $profileImageUrl,
            ':user_id' => $user['id'],
        ]);
        $user['profile_image_url'] = $profileImageUrl;
    }

    $pdo->commit();

    api_start_session();
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['user_name'] = $user['first_name'] . ' ' . $user['last_name'];
    $_SESSION['user_email'] = $user['email'];
    $_SESSION['user_role'] = 'guest';
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

    api_json(200, [
        'success' => true,
        'message' => 'Signed in successfully.',
        'redirect' => '../../../index.html',
        'user' => [
            'id' => (int) $user['id'],
            'name' => $user['first_name'] . ' ' . $user['last_name'],
            'email' => $user['email'],
            'role' => 'guest',
            'profile_image_url' => $user['profile_image_url'] ?? null,
        ],
        'csrf_token' => $_SESSION['csrf_token'],
    ]);
} catch (PDOException $exception) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[Firebase sign-in database error] ' . $exception->getMessage());
    api_json(500, ['success' => false, 'message' => 'Social sign-in could not be completed. Please try again.']);
}
