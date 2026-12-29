<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/property-content.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, PATCH, DELETE');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}
$admin = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();

if ($method === 'GET') {
    try {
        $media = api_database()->query('
            SELECT id, title, alt_text, category, image_path, is_published, sort_order
            FROM gallery_media
            ORDER BY sort_order, title, id
        ')->fetchAll();
        foreach ($media as &$item) {
            $item['id'] = (int) $item['id'];
            $item['is_published'] = (bool) $item['is_published'];
            $item['sort_order'] = (int) $item['sort_order'];
        }
        unset($item);
        api_json(200, ['success' => true, 'media' => $media]);
    } catch (PDOException $exception) {
        api_database_error('Admin Gallery API', $exception);
    }
}

$data = api_request_data();
if ($method === 'PATCH') {
    api_reject_unknown_fields($data, ['id', 'is_published']);
    api_require_fields($data, ['id', 'is_published']);
    $id = api_body_integer($data, 'id');
    if ($id < 1 || !is_bool($data['is_published'])) {
        api_json(422, ['success' => false, 'message' => 'Choose a valid gallery image and visibility status.']);
    }
    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $currentStmt = $pdo->prepare('SELECT is_published FROM gallery_media WHERE id = :id FOR UPDATE');
        $currentStmt->execute([':id' => $id]);
        $currentStatus = $currentStmt->fetchColumn();
        if ($currentStatus === false) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Gallery image not found.']);
        }
        $pdo->prepare('UPDATE gallery_media SET is_published = :is_published WHERE id = :id')
            ->execute([':is_published' => (int) $data['is_published'], ':id' => $id]);
        api_audit($pdo, $admin['id'], $data['is_published'] ? 'publish' : 'archive', 'gallery_media', (string) $id, [
            'previous_is_published' => (bool) $currentStatus,
            'is_published' => $data['is_published'],
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'message' => $data['is_published']
                ? 'Gallery image published.'
                : 'Gallery image archived and hidden from the public gallery.',
        ]);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
        api_database_error('Admin Gallery Visibility API', $exception);
    }
}

if ($method === 'DELETE') {
    api_reject_unknown_fields($data, ['id']);
    api_require_fields($data, ['id']);
    $id = api_body_integer($data, 'id');
    if ($id < 1) api_json(422, ['success' => false, 'message' => 'Choose a valid gallery image.']);
    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('UPDATE gallery_media SET is_published = 0 WHERE id = :id');
        $stmt->execute([':id' => $id]);
        if ($stmt->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT 1 FROM gallery_media WHERE id = :id');
            $exists->execute([':id' => $id]);
            if ($exists->fetchColumn()) {
                $pdo->commit();
                api_json(200, ['success' => true, 'message' => 'Gallery image is already archived.']);
            }
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Gallery image not found.']);
        }
        api_audit($pdo, $admin['id'], 'archive', 'gallery_media', (string) $id, []);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Gallery image archived and hidden from the public gallery.']);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
        api_database_error('Admin Gallery Delete API', $exception);
    }
}

api_reject_unknown_fields($data, [
    'id', 'title', 'alt_text', 'category', 'image_file', 'is_published', 'sort_order',
]);
api_require_fields($data, ['title', 'alt_text', 'category', 'image_file', 'is_published', 'sort_order']);
$title = api_body_string($data, 'title');
$altText = api_body_string($data, 'alt_text');
$category = api_body_string($data, 'category');
$imageFile = api_body_string($data, 'image_file');
$imagePath = api_property_image_path($imageFile, true);
$sortOrder = api_body_integer($data, 'sort_order');
if (!is_bool($data['is_published']) || mb_strlen($title) > 120 || mb_strlen($altText) > 255 ||
    mb_strlen($category) > 40 || $sortOrder < 0 || $sortOrder > 65535) {
    api_json(422, ['success' => false, 'message' => 'Check the gallery details and try again.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare('
            INSERT INTO gallery_media (title, alt_text, category, image_path, is_published, sort_order)
            VALUES (:title, :alt_text, :category, :image_path, :is_published, :sort_order)
        ');
    } else {
        $id = api_body_integer($data, 'id');
        if ($id < 1) api_json(422, ['success' => false, 'message' => 'Choose a valid gallery image.']);
        $stmt = $pdo->prepare('
            UPDATE gallery_media
            SET title = :title, alt_text = :alt_text, category = :category,
                image_path = :image_path, is_published = :is_published, sort_order = :sort_order
            WHERE id = :id
        ');
        $stmt->bindValue(':id', $id, PDO::PARAM_INT);
    }
    $stmt->execute([
        ':title' => $title,
        ':alt_text' => $altText,
        ':category' => $category,
        ':image_path' => $imagePath,
        ':is_published' => (int) $data['is_published'],
        ':sort_order' => $sortOrder,
    ]);
    $id = $method === 'POST' ? (int) $pdo->lastInsertId() : $id;
    if ($method === 'PUT' && $stmt->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM gallery_media WHERE id = :id');
        $exists->execute([':id' => $id]);
        if (!$exists->fetchColumn()) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Gallery image not found.']);
        }
    }
    api_audit($pdo, $admin['id'], $method === 'POST' ? 'create' : 'update', 'gallery_media', (string) $id, []);
    $pdo->commit();
    api_json($method === 'POST' ? 201 : 200, ['success' => true, 'message' => 'Gallery image saved.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    api_database_error('Admin Gallery Save API', $exception);
}
