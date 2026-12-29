<?php

require_once __DIR__ . '/http.php';

function api_load_system_settings(PDO $pdo): array
{
    $stmt = $pdo->query("
        SELECT resort_email, resort_phone, resort_address, booking_hold_minutes,
            food_vat_basis_points, food_service_basis_points, gcash_enabled, card_enabled,
            notify_reservations, notify_food_orders, notify_guest_messages,
            notify_contact_inquiries, updated_at
        FROM system_settings
        WHERE id = 1
        LIMIT 1
    ");
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    if (!is_array($row)) {
        api_json(503, ['success' => false, 'message' => 'System settings are not initialized. Apply the latest database migration.']);
    }

    foreach ([
        'booking_hold_minutes',
        'food_vat_basis_points',
        'food_service_basis_points',
    ] as $field) {
        $row[$field] = (int) $row[$field];
    }
    foreach ([
        'gcash_enabled',
        'card_enabled',
        'notify_reservations',
        'notify_food_orders',
        'notify_guest_messages',
        'notify_contact_inquiries',
    ] as $field) {
        $row[$field] = (bool) $row[$field];
    }
    $row['food_vat_percent'] = $row['food_vat_basis_points'] / 100;
    $row['food_service_percent'] = $row['food_service_basis_points'] / 100;

    return $row;
}

function api_public_system_settings(array $settings): array
{
    $provider = api_online_payment_provider();
    return [
        'resort_email' => $settings['resort_email'],
        'resort_phone' => $settings['resort_phone'],
        'resort_address' => $settings['resort_address'],
        'booking_hold_minutes' => $settings['booking_hold_minutes'],
        'food_vat_percent' => $settings['food_vat_percent'],
        'food_service_percent' => $settings['food_service_percent'],
        'gcash_enabled' => $settings['gcash_enabled'],
        'card_enabled' => $settings['card_enabled'],
        'payment_provider' => $provider ?? 'unavailable',
        'online_payments_ready' => api_online_payment_provider_is_configured($provider) &&
            ($provider === 'demo' || function_exists('curl_init')),
    ];
}
