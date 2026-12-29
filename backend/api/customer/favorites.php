<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'DELETE'], true)) {
    header('Allow: GET, POST, DELETE');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$user = api_require_role('guest');

if ($method === 'GET') {
    try {
        $stmt = api_database()->prepare("
            SELECT t.id, t.slug, t.name, t.category, t.description, t.max_guests, t.cover_image,
                (SELECT MIN(n.amount_pesos) FROM nightly_rates AS n
                    WHERE n.accommodation_type_id = t.id AND n.is_active = 1
                        AND n.stay_date >= CURRENT_DATE()) AS starting_rate_pesos
            FROM guest_favorites AS f
            JOIN accommodation_types AS t ON t.id = f.accommodation_type_id
            WHERE f.user_id = :user_id AND t.status = 'published'
            ORDER BY f.created_at DESC, t.name
        ");
        $stmt->execute([':user_id' => $user['id']]);
        $favorites = array_map(static function (array $row): array {
            $row['id'] = (int) $row['id'];
            $row['max_guests'] = (int) $row['max_guests'];
            $row['starting_rate_pesos'] = $row['starting_rate_pesos'] === null
                ? null
                : (int) $row['starting_rate_pesos'];
            return $row;
        }, $stmt->fetchAll());
        api_json(200, ['success' => true, 'favorites' => $favorites]);
    } catch (PDOException $exception) {
        api_database_error('Customer Favorites API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
api_reject_unknown_fields($data, ['accommodation_type_id']);
api_require_fields($data, ['accommodation_type_id']);
$accommodationId = api_body_integer($data, 'accommodation_type_id');
if ($accommodationId < 1) {
    api_json(422, ['success' => false, 'message' => 'Choose a valid accommodation.']);
}

try {
    $pdo = api_database();
    if ($method === 'POST') {
        $check = $pdo->prepare("
            SELECT id FROM accommodation_types
            WHERE id = :id AND status = 'published'
        ");
        $check->execute([':id' => $accommodationId]);
        if (!$check->fetchColumn()) {
            api_json(404, ['success' => false, 'message' => 'This accommodation is not available to save.']);
        }
        $stmt = $pdo->prepare('
            INSERT INTO guest_favorites (user_id, accommodation_type_id)
            VALUES (:user_id, :accommodation_id)
            ON DUPLICATE KEY UPDATE created_at = created_at
        ');
        $pdo->beginTransaction();
        $stmt->execute([':user_id' => $user['id'], ':accommodation_id' => $accommodationId]);
        if ($stmt->rowCount() > 0) {
            api_audit($pdo, $user['id'], 'favorite.added', 'accommodation_type', (string) $accommodationId, []);
        }
        $pdo->commit();
        api_json(200, ['success' => true, 'saved' => true, 'message' => 'Accommodation saved to your favorites.']);
    }

    $pdo->beginTransaction();
    $stmt = $pdo->prepare('
        DELETE FROM guest_favorites
        WHERE user_id = :user_id AND accommodation_type_id = :accommodation_id
    ');
    $stmt->execute([':user_id' => $user['id'], ':accommodation_id' => $accommodationId]);
    if ($stmt->rowCount() > 0) {
        api_audit($pdo, $user['id'], 'favorite.removed', 'accommodation_type', (string) $accommodationId, []);
    }
    $pdo->commit();
    api_json(200, ['success' => true, 'saved' => false, 'message' => 'Accommodation removed from your favorites.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    api_database_error('Customer Favorite Update API', $exception);
}
