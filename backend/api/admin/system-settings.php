<?php

require_once __DIR__ . '/../shared/system-settings.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PUT'], true)) {
    header('Allow: GET, PUT');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$user = api_require_role('admin');

if ($method === 'GET') {
    try {
        api_json(200, [
            'success' => true,
            'settings' => api_load_system_settings(api_database()),
        ]);
    } catch (PDOException $exception) {
        api_database_error('Admin System Settings API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$fields = [
    'resort_email',
    'resort_phone',
    'resort_address',
    'booking_hold_minutes',
    'food_vat_percent',
    'food_service_percent',
    'gcash_enabled',
    'card_enabled',
    'notify_reservations',
    'notify_food_orders',
    'notify_guest_messages',
    'notify_contact_inquiries',
];
$data = api_request_data();
api_reject_unknown_fields($data, $fields);
api_require_fields($data, $fields);

foreach (['resort_email', 'resort_phone', 'resort_address'] as $field) {
    if (!is_string($data[$field])) {
        api_json(422, ['success' => false, 'message' => 'Contact details must be text.']);
    }
    $data[$field] = trim($data[$field]);
}
if (!filter_var($data['resort_email'], FILTER_VALIDATE_EMAIL) ||
    strlen($data['resort_email']) > 180) {
    api_json(422, ['success' => false, 'message' => 'Enter a valid resort email address.']);
}
if (!preg_match('/^\+?[0-9(). -]{7,29}$/', $data['resort_phone'])) {
    api_json(422, ['success' => false, 'message' => 'Enter a valid resort phone number.']);
}
if ($data['resort_address'] === '' || mb_strlen($data['resort_address']) > 255) {
    api_json(422, ['success' => false, 'message' => 'Enter an address of 255 characters or fewer.']);
}
if (!is_int($data['booking_hold_minutes']) ||
    $data['booking_hold_minutes'] < 5 || $data['booking_hold_minutes'] > 120) {
    api_json(422, ['success' => false, 'message' => 'Booking holds must be between 5 and 120 minutes.']);
}

$basisPoints = [];
foreach ([
    'food_vat_percent' => 'food_vat_basis_points',
    'food_service_percent' => 'food_service_basis_points',
] as $field => $databaseField) {
    $value = $data[$field];
    if ((!is_int($value) && !is_float($value)) || !is_finite((float) $value) ||
        $value < 0 || $value > 30 || abs(($value * 100) - round($value * 100)) > 0.0001) {
        api_json(422, ['success' => false, 'message' => 'Food charge percentages must be between 0 and 30 with up to 2 decimal places.']);
    }
    $basisPoints[$databaseField] = (int) round($value * 100);
}

$booleanFields = [
    'gcash_enabled',
    'card_enabled',
    'notify_reservations',
    'notify_food_orders',
    'notify_guest_messages',
    'notify_contact_inquiries',
];
foreach ($booleanFields as $field) {
    if (!is_bool($data[$field])) {
        api_json(422, ['success' => false, 'message' => 'Payment and notification settings must be true or false.']);
    }
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $stmt = $pdo->prepare("
        UPDATE system_settings
        SET resort_email = :resort_email,
            resort_phone = :resort_phone,
            resort_address = :resort_address,
            booking_hold_minutes = :booking_hold_minutes,
            food_vat_basis_points = :food_vat_basis_points,
            food_service_basis_points = :food_service_basis_points,
            gcash_enabled = :gcash_enabled,
            card_enabled = :card_enabled,
            notify_reservations = :notify_reservations,
            notify_food_orders = :notify_food_orders,
            notify_guest_messages = :notify_guest_messages,
            notify_contact_inquiries = :notify_contact_inquiries,
            updated_by = :updated_by
        WHERE id = 1
    ");
    $stmt->execute([
        ':resort_email' => $data['resort_email'],
        ':resort_phone' => $data['resort_phone'],
        ':resort_address' => $data['resort_address'],
        ':booking_hold_minutes' => $data['booking_hold_minutes'],
        ':food_vat_basis_points' => $basisPoints['food_vat_basis_points'],
        ':food_service_basis_points' => $basisPoints['food_service_basis_points'],
        ':gcash_enabled' => (int) $data['gcash_enabled'],
        ':card_enabled' => (int) $data['card_enabled'],
        ':notify_reservations' => (int) $data['notify_reservations'],
        ':notify_food_orders' => (int) $data['notify_food_orders'],
        ':notify_guest_messages' => (int) $data['notify_guest_messages'],
        ':notify_contact_inquiries' => (int) $data['notify_contact_inquiries'],
        ':updated_by' => $user['id'],
    ]);
    if ($stmt->rowCount() === 0) {
        $exists = $pdo->query('SELECT 1 FROM system_settings WHERE id = 1')->fetchColumn();
        if ($exists === false) {
            $pdo->rollBack();
            api_json(503, ['success' => false, 'message' => 'System settings are not initialized. Apply the latest database migration.']);
        }
    }
    api_audit($pdo, $user['id'], 'system_settings.updated', 'system_settings', '1', [
        'updated_fields' => $fields,
    ]);
    $pdo->commit();
    api_json(200, [
        'success' => true,
        'message' => 'System settings saved.',
        'settings' => api_load_system_settings($pdo),
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin System Settings API', $exception);
}
