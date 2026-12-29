<?php

function api_property_image_path(?string $file, bool $required = false): ?string
{
    if ($file === null || $file === '') {
        if ($required) {
            api_json(422, ['success' => false, 'message' => 'Choose an existing JPG, PNG, or WebP image filename.']);
        }
        return null;
    }

    if (strlen($file) > 120 || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._-]*\.(?:jpe?g|png|webp)$/i', $file)) {
        api_json(422, ['success' => false, 'message' => 'Use an image filename from the assets/images folder.']);
    }

    $imageRoot = realpath(dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'images');
    $imagePath = $imageRoot === false ? false : realpath($imageRoot . DIRECTORY_SEPARATOR . $file);
    if ($imageRoot === false || $imagePath === false || !is_file($imagePath) ||
        !str_starts_with(strtolower($imagePath), strtolower($imageRoot . DIRECTORY_SEPARATOR))) {
        api_json(422, ['success' => false, 'message' => 'That image file does not exist in assets/images.']);
    }

    return 'assets/images/' . $file;
}
