<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PUT'], true)) {
    header('Allow: GET, PUT');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$user = api_require_role('guest');

if ($method === 'GET') {
    try {
        $pdo = api_database();
        $stmt = $pdo->prepare('
            SELECT email_booking_updates, email_offers, sms_alerts
            FROM guest_preferences
            WHERE user_id = :user_id
        ');
        $stmt->execute([':user_id' => $user['id']]);
        $row = $stmt->fetch();
        api_json(200, [
            'success' => true,
            'preferences' => [
                'email_booking_updates' => $row ? (bool) $row['email_booking_updates'] : true,
                'email_offers' => $row ? (bool) $row['email_offers'] : false,
                'sms_alerts' => $row ? (bool) $row['sms_alerts'] : false,
            ],
        ]);
    } catch (PDOException $exception) {
        api_database_error('Customer Preferences API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
$fields = ['email_booking_updates', 'email_offers', 'sms_alerts'];
api_reject_unknown_fields($data, $fields);
api_require_fields($data, $fields);
foreach ($fields as $field) {
    if (!is_bool($data[$field])) {
        api_json(422, ['success' => false, 'message' => 'Communication preferences must be true or false.']);
    }
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('
        INSERT INTO guest_preferences (user_id, email_booking_updates, email_offers, sms_alerts)
        VALUES (:user_id, :email_booking_updates, :email_offers, :sms_alerts)
        ON DUPLICATE KEY UPDATE
            email_booking_updates = VALUES(email_booking_updates),
            email_offers = VALUES(email_offers),
            sms_alerts = VALUES(sms_alerts)
    ');
    $stmt->execute([
        ':user_id' => $user['id'],
        ':email_booking_updates' => (int) $data['email_booking_updates'],
        ':email_offers' => (int) $data['email_offers'],
        ':sms_alerts' => (int) $data['sms_alerts'],
    ]);
    api_audit($pdo, $user['id'], 'update', 'guest_preferences', (string) $user['id'], [
        'preferences' => $data,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'message' => 'Communication preferences saved.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Customer Preferences Update API', $exception);
}
