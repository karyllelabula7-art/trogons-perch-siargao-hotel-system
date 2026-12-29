<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/profile-image-upload.php';

api_require_method('POST');
$admin = api_require_admin_write();
$imageType = $_POST['image_type'] ?? '';
if (!is_string($imageType) || !in_array($imageType, ['avatar', 'cover'], true)) {
    api_json(422, ['success' => false, 'message' => 'Choose whether to update the profile photo or cover image.']);
}

$storedImage = api_store_profile_image($_FILES['profile_image'] ?? null);
$destination = $storedImage['absolute_path'];
$relativePath = $storedImage['relative_path'];
$mimeType = $storedImage['mime_type'];
$width = $storedImage['width'];
$height = $storedImage['height'];
$uploadDirectory = dirname($destination);

$profileField = $imageType === 'avatar' ? 'profile_image_url' : 'profile_cover_image_url';
$pdo = null;
try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $currentStmt = $pdo->prepare("
        SELECT $profileField
        FROM users
        WHERE id = :id AND role = 'admin' AND is_active = 1
        LIMIT 1
        FOR UPDATE
    ");
    $currentStmt->execute([':id' => $admin['id']]);
    $currentImage = $currentStmt->fetchColumn();
    if ($currentImage === false) {
        $pdo->rollBack();
        if (is_file($destination) && !unlink($destination)) {
            error_log('[Admin Profile Image API] Could not remove an unclaimed profile image.');
        }
        api_json(404, ['success' => false, 'message' => 'Admin profile not found.']);
    }

    $pdo->prepare("
        UPDATE users
        SET $profileField = :image_url
        WHERE id = :id AND role = 'admin' AND is_active = 1
    ")->execute([
        ':image_url' => $relativePath,
        ':id' => $admin['id'],
    ]);
    api_audit($pdo, $admin['id'], 'update', 'admin_profile', (string) $admin['id'], [
        'image_type' => $imageType,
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
        error_log('[Admin Profile Image API] Could not remove an unsaved profile image.');
    }
    api_database_error('Admin Profile Image API', $exception);
}

if (
    is_string($currentImage) &&
    preg_match('/\Auploads\/profile\/([a-f0-9]{32}\.(?:jpg|png|webp))\z/i', $currentImage, $matches)
) {
    $oldImage = $uploadDirectory . DIRECTORY_SEPARATOR . $matches[1];
    if (is_file($oldImage) && !unlink($oldImage)) {
        error_log('[Admin Profile Image API] Could not remove a replaced profile image.');
    }
}

api_json(200, [
    'success' => true,
    'image_type' => $imageType,
    'image_url' => $relativePath,
    'message' => $imageType === 'avatar'
        ? 'Admin profile photo updated.'
        : 'Admin profile background updated.',
]);
