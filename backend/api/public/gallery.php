<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');

try {
    $media = api_database()->query("
        SELECT id, title, alt_text, category, image_path
        FROM gallery_media
        WHERE is_published = 1
        ORDER BY sort_order, title, id
    ")->fetchAll();
    foreach ($media as &$item) {
        $item['id'] = (int) $item['id'];
    }
    unset($item);
    api_json(200, ['success' => true, 'media' => $media]);
} catch (PDOException $exception) {
    api_database_error('Public Gallery API', $exception);
}
