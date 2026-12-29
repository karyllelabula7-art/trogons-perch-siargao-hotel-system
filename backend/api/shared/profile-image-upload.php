<?php

function api_store_profile_image(mixed $upload): array
{
    if (!is_array($upload) ||
        !isset($upload['error'], $upload['tmp_name'], $upload['size']) ||
        !is_int($upload['error']) ||
        !is_string($upload['tmp_name']) ||
        !is_numeric($upload['size'])) {
        api_json(422, ['success' => false, 'message' => 'Choose an image to upload.']);
    }

    if ($upload['error'] !== UPLOAD_ERR_OK) {
        if ($upload['error'] === UPLOAD_ERR_NO_FILE) {
            api_json(422, ['success' => false, 'message' => 'Choose an image to upload.']);
        }
        $message = $upload['error'] === UPLOAD_ERR_INI_SIZE || $upload['error'] === UPLOAD_ERR_FORM_SIZE
            ? 'The image must be no larger than 5 MB.'
            : 'The image could not be uploaded. Please choose it again.';
        api_json(422, ['success' => false, 'message' => $message]);
    }

    if (!is_uploaded_file($upload['tmp_name'])) {
        api_json(422, ['success' => false, 'message' => 'Choose a valid image file.']);
    }
    if ((int) $upload['size'] < 1 || (int) $upload['size'] > 5 * 1024 * 1024) {
        api_json(422, ['success' => false, 'message' => 'The image must be no larger than 5 MB.']);
    }
    if (!class_exists('finfo') || !extension_loaded('gd')) {
        error_log('[Profile Image Upload] The fileinfo and GD PHP extensions are required.');
        api_json(503, ['success' => false, 'message' => 'Image processing is unavailable. Please contact support.']);
    }

    $mimeTypes = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    $fileInfo = new finfo(FILEINFO_MIME_TYPE);
    $mimeType = $fileInfo->file($upload['tmp_name']);
    $imageInfo = @getimagesize($upload['tmp_name']);
    if (!is_string($mimeType) ||
        !isset($mimeTypes[$mimeType]) ||
        !is_array($imageInfo) ||
        ($imageInfo['mime'] ?? '') !== $mimeType) {
        api_json(422, ['success' => false, 'message' => 'Use a valid JPG, PNG, or WebP image.']);
    }

    $width = (int) $imageInfo[0];
    $height = (int) $imageInfo[1];
    if ($width < 1 || $height < 1 || $width > 6000 || $height > 6000 ||
        $width * $height > 8000000) {
        api_json(422, ['success' => false, 'message' => 'The image dimensions are too large.']);
    }

    $uploadDirectory = dirname(__DIR__, 3)
        . DIRECTORY_SEPARATOR . 'uploads'
        . DIRECTORY_SEPARATOR . 'profile';
    if (!is_dir($uploadDirectory) &&
        !mkdir($uploadDirectory, 0750, true) &&
        !is_dir($uploadDirectory)) {
        api_json(500, ['success' => false, 'message' => 'The image could not be saved. Please try again later.']);
    }

    $imageBytes = file_get_contents($upload['tmp_name']);
    if ($imageBytes === false) {
        api_json(422, ['success' => false, 'message' => 'The image could not be read. Please choose it again.']);
    }
    $image = @imagecreatefromstring($imageBytes);
    unset($imageBytes);
    if ($image === false) {
        api_json(422, ['success' => false, 'message' => 'Use a valid JPG, PNG, or WebP image.']);
    }

    if ($mimeType === 'image/jpeg' && function_exists('exif_read_data')) {
        $exif = @exif_read_data($upload['tmp_name'], 'IFD0');
        $rotation = [
            3 => 180,
            6 => -90,
            8 => 90,
        ][(int) ($exif['Orientation'] ?? 1)] ?? null;
        if ($rotation !== null) {
            $rotatedImage = @imagerotate($image, $rotation, 0);
            if ($rotatedImage === false) {
                imagedestroy($image);
                error_log('[Profile Image Upload] Could not normalize JPEG orientation.');
                api_json(500, ['success' => false, 'message' => 'The image could not be processed. Please try again.']);
            }
            imagedestroy($image);
            $image = $rotatedImage;
        }
    }

    if ($mimeType === 'image/png') {
        imagealphablending($image, false);
        imagesavealpha($image, true);
    }

    $temporaryPath = tempnam($uploadDirectory, '.profile-image-');
    if ($temporaryPath === false) {
        imagedestroy($image);
        error_log('[Profile Image Upload] Could not create a temporary image file.');
        api_json(500, ['success' => false, 'message' => 'The image could not be saved. Please try again later.']);
    }

    try {
        $randomFilename = random_bytes(16);
    } catch (Throwable $exception) {
        imagedestroy($image);
        unlink($temporaryPath);
        error_log('[Profile Image Upload] Could not generate a secure filename.');
        api_json(500, ['success' => false, 'message' => 'The image could not be saved. Please try again later.']);
        return [];
    }
    $filename = bin2hex($randomFilename) . '.' . $mimeTypes[$mimeType];

    $encoded = match ($mimeType) {
        'image/jpeg' => @imagejpeg($image, $temporaryPath, 88),
        'image/png' => @imagepng($image, $temporaryPath, 6),
        'image/webp' => function_exists('imagewebp')
            ? @imagewebp($image, $temporaryPath, 85)
            : false,
    };
    imagedestroy($image);

    $destination = $uploadDirectory . DIRECTORY_SEPARATOR . $filename;
    if (!$encoded || !rename($temporaryPath, $destination)) {
        if (is_file($temporaryPath) && !unlink($temporaryPath)) {
            error_log('[Profile Image Upload] Could not remove an incomplete temporary image.');
        }
        error_log('[Profile Image Upload] Image re-encoding failed.');
        api_json(500, ['success' => false, 'message' => 'The image could not be processed. Please try again.']);
    }

    return [
        'absolute_path' => $destination,
        'relative_path' => 'uploads/profile/' . $filename,
        'mime_type' => $mimeType,
        'width' => $width,
        'height' => $height,
    ];
}
