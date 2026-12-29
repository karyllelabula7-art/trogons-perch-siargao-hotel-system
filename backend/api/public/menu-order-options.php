<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/menu-order-options.php';

api_require_method('GET');

$deliveryZones = [];
foreach (menu_order_delivery_zones() as $code => $zone) {
    $deliveryZones[] = [
        'code' => $code,
        'label' => $zone['label'],
        'fee_pesos' => $zone['fee_pesos'],
        'estimated' => $zone['estimated'],
    ];
}

api_json(200, [
    'success' => true,
    'delivery_zones' => $deliveryZones,
    'payment_methods' => [
        ['code' => 'gcash', 'label' => 'GCash'],
        ['code' => 'card', 'label' => 'Debit / Credit Card'],
        ['code' => 'cash_on_delivery', 'label' => 'Cash on delivery'],
    ],
]);
