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
        $experiences = api_database()->query('
            SELECT id, name, category, description, duration, price_pesos, image_path, status, sort_order
            FROM experience_offerings
            ORDER BY sort_order, name, id
        ')->fetchAll();
        foreach ($experiences as &$experience) {
            $experience['id'] = (int) $experience['id'];
            $experience['price_pesos'] = (int) $experience['price_pesos'];
            $experience['sort_order'] = (int) $experience['sort_order'];
        }
        unset($experience);
        api_json(200, ['success' => true, 'experiences' => $experiences]);
    } catch (PDOException $exception) {
        api_database_error('Admin Experiences API', $exception);
    }
}

$data = api_request_data();
if ($method === 'PATCH') {
    api_reject_unknown_fields($data, ['id', 'status']);
    api_require_fields($data, ['id', 'status']);
    $id = api_body_integer($data, 'id');
    $status = api_body_string($data, 'status');
    if ($id < 1 || !in_array($status, ['active', 'inactive'], true)) {
        api_json(422, ['success' => false, 'message' => 'Choose a valid experience and visibility status.']);
    }
    try {
        $pdo = api_database();
        $currentStmt = $pdo->prepare('SELECT status FROM experience_offerings WHERE id = :id FOR UPDATE');
        $pdo->beginTransaction();
        $currentStmt->execute([':id' => $id]);
        $currentStatus = $currentStmt->fetchColumn();
        if ($currentStatus === false) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Experience not found.']);
        }
        $pdo->prepare('UPDATE experience_offerings SET status = :status WHERE id = :id')
            ->execute([':status' => $status, ':id' => $id]);
        api_audit($pdo, $admin['id'], $status === 'active' ? 'publish' : 'archive', 'experience_offering', (string) $id, [
            'previous_status' => $currentStatus,
            'status' => $status,
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'message' => $status === 'active' ? 'Experience published.' : 'Experience archived and hidden from public listings.',
        ]);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
        api_database_error('Admin Experience Visibility API', $exception);
    }
}

if ($method === 'DELETE') {
    api_reject_unknown_fields($data, ['id']);
    api_require_fields($data, ['id']);
    $id = api_body_integer($data, 'id');
    if ($id < 1) api_json(422, ['success' => false, 'message' => 'Choose a valid experience.']);
    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $stmt = $pdo->prepare('UPDATE experience_offerings SET status = \'inactive\' WHERE id = :id');
        $stmt->execute([':id' => $id]);
        if ($stmt->rowCount() === 0) {
            $exists = $pdo->prepare('SELECT 1 FROM experience_offerings WHERE id = :id');
            $exists->execute([':id' => $id]);
            if ($exists->fetchColumn()) {
                $pdo->commit();
                api_json(200, ['success' => true, 'message' => 'Experience is already archived.']);
            }
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Experience not found.']);
        }
        api_audit($pdo, $admin['id'], 'archive', 'experience_offering', (string) $id, []);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Experience archived and hidden from public listings.']);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
        api_database_error('Admin Experience Delete API', $exception);
    }
}

api_reject_unknown_fields($data, [
    'id', 'name', 'category', 'description', 'duration', 'price_pesos', 'image_file', 'status', 'sort_order',
]);
api_require_fields($data, [
    'name', 'category', 'description', 'duration', 'price_pesos', 'image_file', 'status', 'sort_order',
]);
$name = api_body_string($data, 'name');
$category = api_body_string($data, 'category');
$description = api_body_string($data, 'description');
$duration = api_body_string($data, 'duration');
$price = api_body_integer($data, 'price_pesos');
$sortOrder = api_body_integer($data, 'sort_order');
$imageFile = api_body_string($data, 'image_file', false);
$imagePath = api_property_image_path($imageFile);
$status = api_body_string($data, 'status');
if (mb_strlen($name) > 120 || mb_strlen($category) > 60 || mb_strlen($description) > 1500 ||
    mb_strlen($duration) > 80 || $price < 0 || $sortOrder < 0 || $sortOrder > 65535 ||
    !in_array($status, ['active', 'inactive'], true)) {
    api_json(422, ['success' => false, 'message' => 'Check the experience details and try again.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare('
            INSERT INTO experience_offerings (name, category, description, duration, price_pesos, image_path, status, sort_order)
            VALUES (:name, :category, :description, :duration, :price, :image_path, :status, :sort_order)
        ');
    } else {
        $id = api_body_integer($data, 'id');
        if ($id < 1) api_json(422, ['success' => false, 'message' => 'Choose a valid experience.']);
        $stmt = $pdo->prepare('
            UPDATE experience_offerings
            SET name = :name, category = :category, description = :description, duration = :duration,
                price_pesos = :price, image_path = :image_path, status = :status, sort_order = :sort_order
            WHERE id = :id
        ');
        $stmt->bindValue(':id', $id, PDO::PARAM_INT);
    }
    $stmt->execute([
        ':name' => $name,
        ':category' => $category,
        ':description' => $description,
        ':duration' => $duration,
        ':price' => $price,
        ':image_path' => $imagePath,
        ':status' => $status,
        ':sort_order' => $sortOrder,
    ]);
    $id = $method === 'POST' ? (int) $pdo->lastInsertId() : $id;
    if ($method === 'PUT' && $stmt->rowCount() === 0) {
        $exists = $pdo->prepare('SELECT 1 FROM experience_offerings WHERE id = :id');
        $exists->execute([':id' => $id]);
        if (!$exists->fetchColumn()) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Experience not found.']);
        }
    }
    api_audit($pdo, $admin['id'], $method === 'POST' ? 'create' : 'update', 'experience_offering', (string) $id, []);
    $pdo->commit();
    api_json($method === 'POST' ? 201 : 200, ['success' => true, 'message' => 'Experience saved.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    api_database_error('Admin Experience Save API', $exception);
}
