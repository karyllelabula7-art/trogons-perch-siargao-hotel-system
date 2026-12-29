<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');

try {
    $pdo = api_database();
    $stmt = $pdo->query("
        SELECT
            t.id,
            t.slug,
            t.name,
            t.category,
            t.description,
            t.max_guests,
            t.cover_image,
            t.display_on_home,
            (
                SELECT MIN(n.amount_pesos)
                FROM nightly_rates AS n
                WHERE n.accommodation_type_id = t.id
                    AND n.is_active = 1
                    AND n.stay_date >= CURRENT_DATE()
            ) AS starting_rate_pesos,
            COUNT(u.id) AS active_units
        FROM accommodation_types AS t
        LEFT JOIN accommodation_units AS u
            ON u.accommodation_type_id = t.id
            AND u.status = 'active'
        WHERE t.status = 'published'
        GROUP BY t.id
        ORDER BY t.name
    ");

    $accommodations = array_map(static function (array $row): array {
        return [
            'id' => (int) $row['id'],
            'slug' => $row['slug'],
            'name' => $row['name'],
            'category' => $row['category'],
            'description' => $row['description'],
            'max_guests' => (int) $row['max_guests'],
            'cover_image' => $row['cover_image'],
            'display_on_home' => (bool) $row['display_on_home'],
            'starting_rate_pesos' => $row['starting_rate_pesos'] === null
                ? null
                : (int) $row['starting_rate_pesos'],
            'active_units' => (int) $row['active_units'],
        ];
    }, $stmt->fetchAll());

    api_json(200, ['success' => true, 'accommodations' => $accommodations]);
} catch (PDOException $exception) {
    api_database_error('Public Accommodations API', $exception);
}
