<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, PATCH, DELETE');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$actor = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();
$categories = [
    'breakfast', 'pizza', 'specials', 'crudos', 'salads', 'mains', 'pasta', 'desserts',
    'drinks_fruit_shake', 'drinks_fruit_juice', 'drinks_coffee_tea', 'drinks_water_soda',
    'drinks_add_ons', 'drinks_classic_cocktails', 'drinks_signature_cocktails',
    'drinks_beer', 'drinks_mocktails', 'wines_red_wine', 'wines_white_wine',
    'wines_sparkling_wine', 'wines_rose', 'premium_cuts', 'premium_sides',
];

if ($method === 'GET') {
    try {
        $stmt = $pdo->query("
            SELECT id, category, name, description, display_price, order_option,
                image_key, tag, is_active, created_at, updated_at
            FROM menu_catalog_items
            ORDER BY category, name, id
        ");
        $items = array_map(static function (array $row): array {
            $row['id'] = (int) $row['id'];
            $row['is_active'] = (bool) $row['is_active'];
            return $row;
        }, $stmt->fetchAll());
        api_json(200, ['success' => true, 'items' => $items]);
    } catch (PDOException $exception) {
        api_database_error('Admin Menu Catalog API', $exception);
    }
}

$id = $method === 'POST' ? null : api_request_id();
if ($method === 'DELETE') {
    try {
        $stmt = $pdo->prepare('SELECT id, is_active FROM menu_catalog_items WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Menu item not found.']);
        }
        if ((bool) $current['is_active']) {
            $pdo->beginTransaction();
            $pdo->prepare('UPDATE menu_catalog_items SET is_active = 0 WHERE id = :id')->execute([':id' => $id]);
            api_audit($pdo, $actor['id'], 'archive', 'menu_catalog_item', (string) $id, [
                'previous_status' => 'active',
                'status' => 'inactive',
            ]);
            $pdo->commit();
        }
        api_json(200, ['success' => true, 'message' => 'Menu item archived.']);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Menu Catalog Archive API', $exception);
    }
}

$data = api_request_data();
if ($method === 'PATCH') {
    api_reject_unknown_fields($data, ['is_active']);
    api_require_fields($data, ['is_active']);
    if (!is_bool($data['is_active'])) {
        api_json(422, ['success' => false, 'message' => 'is_active must be a boolean.']);
    }
    try {
        $stmt = $pdo->prepare('SELECT is_active FROM menu_catalog_items WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $previous = $stmt->fetchColumn();
        if ($previous === false) {
            api_json(404, ['success' => false, 'message' => 'Menu item not found.']);
        }
        $pdo->beginTransaction();
        $pdo->prepare('UPDATE menu_catalog_items SET is_active = :is_active WHERE id = :id')
            ->execute([':is_active' => $data['is_active'] ? 1 : 0, ':id' => $id]);
        api_audit($pdo, $actor['id'], 'menu_catalog_item.status_changed', 'menu_catalog_item', (string) $id, [
            'from' => (bool) $previous,
            'to' => $data['is_active'],
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Menu item visibility updated.']);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Menu Catalog Status API', $exception);
    }
}

api_reject_unknown_fields($data, [
    'category', 'name', 'description', 'display_price', 'order_option', 'image_key', 'tag',
]);
if ($method === 'POST' || $method === 'PUT') {
    api_require_fields($data, ['category', 'name', 'display_price']);
}

$current = null;
if ($id !== null) {
    $stmt = $pdo->prepare('SELECT * FROM menu_catalog_items WHERE id = :id');
    $stmt->execute([':id' => $id]);
    $current = $stmt->fetch();
    if (!$current) {
        api_json(404, ['success' => false, 'message' => 'Menu item not found.']);
    }
}

$category = array_key_exists('category', $data)
    ? api_body_string($data, 'category')
    : (string) ($current['category'] ?? '');
$name = array_key_exists('name', $data)
    ? api_body_string($data, 'name')
    : (string) ($current['name'] ?? '');
$description = array_key_exists('description', $data)
    ? api_body_string($data, 'description', false)
    : ($current['description'] ?? null);
$price = array_key_exists('display_price', $data)
    ? api_body_string($data, 'display_price')
    : (string) ($current['display_price'] ?? '');
$orderOption = array_key_exists('order_option', $data)
    ? (api_body_string($data, 'order_option', false) ?? '')
    : (string) ($current['order_option'] ?? '');
$imageKey = array_key_exists('image_key', $data)
    ? api_body_string($data, 'image_key', false)
    : ($current['image_key'] ?? null);
$tag = array_key_exists('tag', $data)
    ? api_body_string($data, 'tag', false)
    : ($current['tag'] ?? null);

if (!in_array($category, $categories, true)) {
    api_json(422, ['success' => false, 'message' => 'Choose a supported food category.']);
}
$characterLength = static function (?string $value): int {
    return preg_match_all('/./us', $value ?? '', $matches);
};
if ($characterLength($name) > 160 || $characterLength($description) > 1000 ||
    $characterLength($price) > 40 || $characterLength($orderOption) > 80 ||
    $characterLength($imageKey) > 120 || $characterLength($tag) > 40) {
    api_json(422, ['success' => false, 'message' => 'One or more menu fields exceed the allowed length.']);
}
if ($imageKey !== null && !preg_match('/^[a-zA-Z0-9._-]+$/', $imageKey)) {
    api_json(422, ['success' => false, 'message' => 'Image key may contain letters, numbers, dots, underscores, and hyphens only.']);
}

try {
    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare("
            INSERT INTO menu_catalog_items
                (category, name, description, display_price, order_option, image_key, tag)
            VALUES
                (:category, :name, :description, :display_price, :order_option, :image_key, :tag)
        ");
    } else {
        $stmt = $pdo->prepare("
            UPDATE menu_catalog_items
            SET category = :category, name = :name, description = :description,
                display_price = :display_price, order_option = :order_option,
                image_key = :image_key, tag = :tag
            WHERE id = :id
        ");
    }
    $params = [
        ':category' => $category,
        ':name' => $name,
        ':description' => $description,
        ':display_price' => $price,
        ':order_option' => $orderOption,
        ':image_key' => $imageKey,
        ':tag' => $tag,
    ];
    if ($method === 'PUT') {
        $params[':id'] = $id;
    }
    $stmt->execute($params);
    $itemId = $id ?? (int) $pdo->lastInsertId();
    api_audit($pdo, $actor['id'], $method === 'POST' ? 'create' : 'update', 'menu_catalog_item', (string) $itemId, [
        'category' => $category,
        'name' => $name,
        'display_price' => $price,
        'order_option' => $orderOption,
    ]);
    $pdo->commit();
    api_json($method === 'POST' ? 201 : 200, [
        'success' => true,
        'message' => $method === 'POST' ? 'Menu item added.' : 'Menu item updated.',
        'id' => $itemId,
    ]);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Menu Catalog Save API', $exception);
}
