<?php

require_once __DIR__ . '/../shared/http.php';
api_require_method('GET');

try {
    $stmt = api_database()->query("
        SELECT category, name, description, display_price AS price,
            order_option, image_key AS image, tag
        FROM menu_catalog_items
        WHERE is_active = 1
        ORDER BY category, name, id
    ");
    $items = array_map(static function (array $item): array {
        if (preg_match('/^PHP\\s+([0-9,]+)$/', $item['price'], $matches)) {
            $item['price'] = '₱' . $matches[1];
        }
        $item['order_option'] = $item['order_option'] ?? '';
        return $item;
    }, $stmt->fetchAll());
    api_json(200, ['success' => true, 'items' => $items]);
} catch (PDOException $exception) {
    api_database_error('Public Menu Catalog API', $exception);
}
