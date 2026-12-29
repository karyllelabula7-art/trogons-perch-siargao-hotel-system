<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/profile-image-upload.php';

api_require_method('POST');
$user = api_require_role('guest');

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$storedImage = api_store_profile_image($_FILES['profile_image'] ?? null);
$destination = $storedImage['absolute_path'];
$relativePath = $storedImage['relative_path'];
$mimeType = $storedImage['mime_type'];
$width = $storedImage['width'];
$height = $storedImage['height'];
$uploadDirectory = dirname($destination);

$pdo = null;
try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $currentStmt = $pdo->prepare('
        SELECT profile_image_url
        FROM users
        WHERE id = :id AND role = "guest" AND is_active = 1
        LIMIT 1
        FOR UPDATE
    ');
    $currentStmt->execute([':id' => $user['id']]);
    $currentImage = $currentStmt->fetchColumn();
    if ($currentImage === false) {
        $pdo->rollBack();
        if (is_file($destination) && !unlink($destination)) {
            error_log('[Customer Profile Image API] Could not remove an unclaimed profile image.');
        }
        api_json(404, ['success' => false, 'message' => 'Guest profile not found.']);
    }

    $update = $pdo->prepare('
        UPDATE users
        SET profile_image_url = :profile_image_url
        WHERE id = :id AND role = "guest" AND is_active = 1
    ');
    $update->execute([
        ':profile_image_url' => $relativePath,
        ':id' => $user['id'],
    ]);
    api_audit($pdo, $user['id'], 'update', 'customer_profile_image', (string) $user['id'], [
        'mime_type' => $mimeType,
        'width' => $width,
        'height' => $height,
    ]);
    $pdo->commit();
} catch (PDOException $exception) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if (is_file($destination) && !unlink($destination)) {
        error_log('[Customer Profile Image API] Could not remove an unsaved profile image.');
    }
    api_database_error('Customer Profile Image API', $exception);
}

if (is_string($currentImage) &&
    preg_match('/\Auploads\/profile\/([a-f0-9]{32}\.(?:jpg|png|webp))\z/i', $currentImage, $matches)) {
    $oldImage = $uploadDirectory . DIRECTORY_SEPARATOR . $matches[1];
    if (is_file($oldImage) && !unlink($oldImage)) {
        error_log('[Customer Profile Image API] Could not remove a replaced profile image.');
    }
}

api_json(200, [
    'success' => true,
    'message' => 'Your profile photo has been updated.',
    'profile_image_url' => $relativePath,
]);
