<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');

try {
    $stmt = api_database()->query("
        SELECT id, name, category, description, duration, price_pesos, image_path
        FROM experience_offerings
        WHERE status = 'active'
        ORDER BY sort_order, name, id
    ");
    $experiences = array_map(static function (array $experience): array {
        $experience['id'] = (int) $experience['id'];
        $experience['price_pesos'] = (int) $experience['price_pesos'];
        return $experience;
    }, $stmt->fetchAll());
    api_json(200, ['success' => true, 'experiences' => $experiences]);
} catch (PDOException $exception) {
    api_database_error('Public Experiences API', $exception);
}
