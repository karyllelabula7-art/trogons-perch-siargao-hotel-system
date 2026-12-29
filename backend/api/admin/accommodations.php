<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, PATCH, DELETE');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$actor = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();

if ($method === 'GET') {
    $id = api_request_id(false);
    if ($id !== null) {
        $stmt = $pdo->prepare("
            SELECT t.id, t.slug, t.name, t.category, t.description, t.max_guests,
                t.cover_image, t.status, t.created_at, t.updated_at,
                COUNT(u.id) AS active_units
            FROM accommodation_types AS t
            LEFT JOIN accommodation_units AS u
                ON u.accommodation_type_id = t.id AND u.status = 'active'
            WHERE t.id = :id
            GROUP BY t.id
        ");
        $stmt->execute([':id' => $id]);
        $accommodation = $stmt->fetch();
        if (!$accommodation) {
            api_json(404, ['success' => false, 'message' => 'Accommodation type not found.']);
        }
        $accommodation['id'] = (int) $accommodation['id'];
        $accommodation['max_guests'] = (int) $accommodation['max_guests'];
        $accommodation['active_units'] = (int) $accommodation['active_units'];
        api_json(200, ['success' => true, 'accommodation' => $accommodation]);
    }

    $stmt = $pdo->query("
        SELECT t.id, t.slug, t.name, t.category, t.description, t.max_guests,
            t.cover_image, t.status, t.created_at, t.updated_at,
            COUNT(u.id) AS active_units
        FROM accommodation_types AS t
        LEFT JOIN accommodation_units AS u
            ON u.accommodation_type_id = t.id AND u.status = 'active'
        GROUP BY t.id
        ORDER BY t.name, t.id
    ");
    $accommodations = array_map(static function (array $row): array {
        $row['id'] = (int) $row['id'];
        $row['max_guests'] = (int) $row['max_guests'];
        $row['active_units'] = (int) $row['active_units'];
        return $row;
    }, $stmt->fetchAll());
    api_json(200, ['success' => true, 'accommodations' => $accommodations]);
}

$id = $method === 'POST' ? null : api_request_id();
$data = $method === 'DELETE' ? [] : api_request_data();
api_reject_unknown_fields($data, ['slug', 'name', 'category', 'description', 'max_guests', 'cover_image', 'status']);
if ($method === 'PUT') {
    api_require_fields($data, ['slug', 'name', 'category', 'description', 'max_guests', 'cover_image', 'status']);
}

try {
    if ($method === 'DELETE') {
        $stmt = $pdo->prepare('SELECT id, status FROM accommodation_types WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Accommodation type not found.']);
        }
        if ($current['status'] === 'archived') {
            api_json(200, ['success' => true, 'message' => 'Accommodation type is already archived.']);
        }

        $pdo->beginTransaction();
        $pdo->prepare("UPDATE accommodation_types SET status = 'archived' WHERE id = :id")
            ->execute([':id' => $id]);
        api_audit($pdo, $actor['id'], 'archive', 'accommodation_type', (string) $id, [
            'previous_status' => $current['status'],
            'status' => 'archived',
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Accommodation type archived.']);
    }

    $current = null;
    if ($id !== null) {
        $stmt = $pdo->prepare('SELECT * FROM accommodation_types WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Accommodation type not found.']);
        }
    }

    $slug = array_key_exists('slug', $data)
        ? api_body_string($data, 'slug')
        : (string) ($current['slug'] ?? '');
    $name = array_key_exists('name', $data)
        ? api_body_string($data, 'name')
        : (string) ($current['name'] ?? '');
    $category = array_key_exists('category', $data)
        ? api_body_string($data, 'category')
        : (string) ($current['category'] ?? '');
    $description = array_key_exists('description', $data)
        ? api_body_string($data, 'description', false)
        : ($current['description'] ?? null);
    $coverImage = array_key_exists('cover_image', $data)
        ? api_body_string($data, 'cover_image', false)
        : ($current['cover_image'] ?? null);
    $maxGuests = array_key_exists('max_guests', $data)
        ? api_body_integer($data, 'max_guests')
        : (int) ($current['max_guests'] ?? 0);
    $status = array_key_exists('status', $data)
        ? api_body_string($data, 'status')
        : (string) ($current['status'] ?? 'draft');

    if (!preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug)) {
        api_json(422, ['success' => false, 'message' => 'slug must contain lowercase letters, numbers, and single hyphens only.']);
    }
    if (mb_strlen($name) > 160 || mb_strlen($category) > 80 ||
        ($description !== null && mb_strlen($description) > 16000) ||
        ($coverImage !== null && mb_strlen($coverImage) > 255) ||
        $maxGuests < 1 || $maxGuests > 65535 ||
        !in_array($status, ['draft', 'published', 'archived'], true)) {
        api_json(422, ['success' => false, 'message' => 'One or more accommodation fields are invalid.']);
    }

    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare("
            INSERT INTO accommodation_types
                (slug, name, category, description, max_guests, cover_image, status)
            VALUES
                (:slug, :name, :category, :description, :max_guests, :cover_image, :status)
        ");
        $stmt->execute([
            ':slug' => $slug,
            ':name' => $name,
            ':category' => $category,
            ':description' => $description,
            ':max_guests' => $maxGuests,
            ':cover_image' => $coverImage,
            ':status' => $status,
        ]);
        $id = (int) $pdo->lastInsertId();
        api_audit($pdo, $actor['id'], 'create', 'accommodation_type', (string) $id, [
            'slug' => $slug,
            'name' => $name,
            'status' => $status,
        ]);
        $pdo->commit();
        api_json(201, ['success' => true, 'id' => $id, 'message' => 'Accommodation type created.']);
    }

    $stmt = $pdo->prepare("
        UPDATE accommodation_types
        SET slug = :slug, name = :name, category = :category,
            description = :description, max_guests = :max_guests,
            cover_image = :cover_image, status = :status
        WHERE id = :id
    ");
    $stmt->execute([
        ':slug' => $slug,
        ':name' => $name,
        ':category' => $category,
        ':description' => $description,
        ':max_guests' => $maxGuests,
        ':cover_image' => $coverImage,
        ':status' => $status,
        ':id' => $id,
    ]);
    api_audit($pdo, $actor['id'], 'update', 'accommodation_type', (string) $id, [
        'slug' => $slug,
        'name' => $name,
        'category' => $category,
        'max_guests' => $maxGuests,
        'status' => $status,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'id' => $id, 'message' => 'Accommodation type updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($exception->getCode() === '23000') {
        api_json(409, ['success' => false, 'message' => 'The slug or a linked record conflicts with existing data.']);
    }
    api_database_error('Admin Accommodations API', $exception);
}
