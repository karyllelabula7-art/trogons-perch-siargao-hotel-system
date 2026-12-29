<?php

require_once __DIR__ . '/../shared/system-settings.php';
require_once __DIR__ . '/../shared/menu-order-options.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PATCH'], true)) {
    header('Allow: GET, POST, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}
$user = api_require_role('guest');
$pdo = null;

if ($method === 'GET') {
    $reference = api_query_string('reference');
    if ($reference === '') {
        try {
            $pdo = api_database();
            $stmt = $pdo->prepare("
                SELECT o.id, o.order_reference, o.status, o.subtotal_pesos, o.vat_pesos,
                    o.service_charge_pesos, o.total_pesos, o.payment_status, o.payment_note,
                    o.customer_note, o.fulfillment_type, o.delivery_address, o.delivery_zone,
                    o.delivery_fee_pesos, o.payment_method, o.payment_provider,
                    o.created_at, o.checkout_url,
                    r.booking_reference AS reservation_reference,
                    r.room_name_snapshot AS reservation_room_name,
                    r.unit_code_snapshot AS reservation_unit_code,
                    COALESCE((SELECT SUM(r.amount_pesos) FROM menu_order_refunds AS r
                        WHERE r.menu_order_id = o.id AND r.status = 'verified'), 0) AS refunded_pesos,
                    COALESCE((SELECT SUM(r.amount_pesos) FROM menu_order_refunds AS r
                        WHERE r.menu_order_id = o.id AND r.status = 'pending'), 0) AS pending_refund_pesos
                FROM menu_orders o
                LEFT JOIN reservations r ON r.id = o.reservation_id
                WHERE o.user_id = :user_id
                ORDER BY o.created_at DESC, o.id DESC
                LIMIT 100
            ");
            $stmt->execute([':user_id' => $user['id']]);
            $orders = $stmt->fetchAll();

            foreach ($orders as &$order) {
                foreach (['subtotal_pesos', 'vat_pesos', 'service_charge_pesos', 'total_pesos', 'delivery_fee_pesos'] as $field) {
                    $order[$field] = $order[$field] === null ? null : (int) $order[$field];
                }
                $order['refunded_pesos'] = (int) $order['refunded_pesos'];
                $order['pending_refund_pesos'] = (int) $order['pending_refund_pesos'];
                $order['test_payment_verification_available'] =
                    api_test_checkout_verification_available($order['payment_provider'] ?: 'paymongo');
                $itemsStmt = $pdo->prepare("
                    SELECT item_name AS name, category, item_option AS `option`,
                        display_price, quantity
                    FROM menu_order_items
                    WHERE menu_order_id = :id
                    ORDER BY id
                ");
                $itemsStmt->execute([':id' => $order['id']]);
                $order['items'] = $itemsStmt->fetchAll();
                $order['can_cancel'] = ($order['status'] === 'pending_payment' ||
                    ($order['status'] === 'pending_confirmation' && $order['payment_method'] === 'cash_on_delivery')) &&
                    in_array($order['payment_status'], ['pending', 'failed'], true) &&
                    ($order['checkout_url'] === null || $order['checkout_url'] === '');
                unset($order['checkout_url']);
                unset($order['id']);
            }
            unset($order);

            api_json(200, ['success' => true, 'orders' => $orders]);
        } catch (PDOException $exception) {
            api_database_error('Customer Menu Orders List API', $exception);
        }
    }
    if (strlen($reference) > 32) {
        api_json(422, ['success' => false, 'message' => 'A valid order reference is required.']);
    }

    try {
        $pdo = api_database();
        $orderStmt = $pdo->prepare("
            SELECT o.id, o.order_reference, o.status, o.subtotal_pesos, o.vat_pesos,
                o.service_charge_pesos, o.total_pesos, o.payment_status, o.payment_note,
                o.customer_note, o.fulfillment_type, o.delivery_address, o.delivery_zone,
                o.delivery_fee_pesos, o.payment_method, o.payment_provider,
                o.created_at, o.checkout_url,
                r.booking_reference AS reservation_reference,
                r.room_name_snapshot AS reservation_room_name,
                r.unit_code_snapshot AS reservation_unit_code,
                COALESCE((SELECT SUM(r.amount_pesos) FROM menu_order_refunds AS r
                    WHERE r.menu_order_id = o.id AND r.status = 'verified'), 0) AS refunded_pesos,
                COALESCE((SELECT SUM(r.amount_pesos) FROM menu_order_refunds AS r
                    WHERE r.menu_order_id = o.id AND r.status = 'pending'), 0) AS pending_refund_pesos
            FROM menu_orders AS o
            LEFT JOIN reservations AS r ON r.id = o.reservation_id
            WHERE o.order_reference = :reference AND o.user_id = :user_id
        ");
        $orderStmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
        $order = $orderStmt->fetch();
        if (!$order) {
            api_json(404, ['success' => false, 'message' => 'Food order not found.']);
        }
        $itemsStmt = $pdo->prepare("
            SELECT item_name AS name, category, item_option AS `option`, display_price, quantity
            FROM menu_order_items
            WHERE menu_order_id = :id
            ORDER BY id
        ");
        $itemsStmt->execute([':id' => $order['id']]);
        foreach (['subtotal_pesos', 'vat_pesos', 'service_charge_pesos', 'total_pesos', 'delivery_fee_pesos'] as $field) {
            $order[$field] = $order[$field] === null ? null : (int) $order[$field];
        }
        $order['refunded_pesos'] = (int) $order['refunded_pesos'];
        $order['pending_refund_pesos'] = (int) $order['pending_refund_pesos'];
        $order['test_payment_verification_available'] =
            api_test_checkout_verification_available($order['payment_provider'] ?: 'paymongo');
        unset($order['id']);
        $order['items'] = $itemsStmt->fetchAll();
        $order['can_cancel'] = ($order['status'] === 'pending_payment' ||
            ($order['status'] === 'pending_confirmation' && $order['payment_method'] === 'cash_on_delivery')) &&
            in_array($order['payment_status'], ['pending', 'failed'], true) &&
            ($order['checkout_url'] === null || $order['checkout_url'] === '');
        unset($order['checkout_url']);
        api_json(200, ['success' => true, 'order' => $order]);
    } catch (PDOException $exception) {
        api_database_error('Customer Menu Order Read API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (
    !is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)
) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

if ($method === 'PATCH') {
    $data = api_request_data();
    api_reject_unknown_fields($data, ['reference', 'action']);
    api_require_fields($data, ['reference', 'action']);
    $reference = api_body_string($data, 'reference');
    $action = api_body_string($data, 'action');
    if (strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference) || $action !== 'cancel') {
        api_json(422, ['success' => false, 'message' => 'A valid order reference and cancel action are required.']);
    }

    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("
            SELECT id, status, payment_status, payment_method, checkout_url
            FROM menu_orders
            WHERE order_reference = :reference AND user_id = :user_id
            FOR UPDATE
        ");
        $stmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
        $order = $stmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Food order not found.']);
        }
        if (!in_array($order['status'], ['pending_payment', 'pending_confirmation'], true) ||
            ($order['status'] === 'pending_confirmation' && $order['payment_method'] !== 'cash_on_delivery') ||
            !in_array($order['payment_status'], ['pending', 'failed'], true) ||
            ($order['checkout_url'] !== null && $order['checkout_url'] !== '')) {
            $pdo->rollBack();
            api_json(409, [
                'success' => false,
                'message' => 'This order can no longer be cancelled online. Contact the resort if you need help.',
            ]);
        }

        $pdo->prepare("
            UPDATE menu_orders
            SET status = 'cancelled', payment_status = 'failed',
                payment_note = 'Cancelled by customer before checkout'
            WHERE id = :id AND status = :status
        ")->execute([':id' => $order['id'], ':status' => $order['status']]);
        api_audit($pdo, $user['id'], 'menu_order.cancelled', 'menu_order', (string) $order['id'], [
            'order_reference' => $reference,
            'reason' => 'Cancelled by customer before checkout',
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Unpaid order cancelled. Its record remains in your history.']);
    } catch (PDOException $exception) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Customer Menu Order Cancellation API', $exception);
    }
}

$data = api_request_data();
api_reject_unknown_fields($data, [
    'items', 'note', 'fulfillment_type', 'delivery_address', 'delivery_zone', 'payment_method',
    'reservation_reference',
]);
api_require_fields($data, ['items', 'note']);
if (!is_array($data['items']) || $data['items'] === [] || count($data['items']) > 50) {
    api_json(422, ['success' => false, 'message' => 'Add between 1 and 50 menu items to your order.']);
}
if (!is_string($data['note']) || mb_strlen(trim($data['note'])) > 1000) {
    api_json(422, ['success' => false, 'message' => 'Order details must be 1,000 characters or fewer.']);
}
$fulfillmentType = $data['fulfillment_type'] ?? 'resort';
$deliveryAddress = $data['delivery_address'] ?? '';
$deliveryZoneCode = $data['delivery_zone'] ?? 'resort';
$paymentMethod = $data['payment_method'] ?? 'gcash';
$reservationReference = $data['reservation_reference'] ?? '';
if (!is_string($fulfillmentType) || !in_array($fulfillmentType, ['resort', 'delivery'], true) ||
    !is_string($deliveryAddress) || mb_strlen(trim($deliveryAddress)) > 500 ||
    !is_string($deliveryZoneCode) || !is_string($paymentMethod) ||
    !in_array($paymentMethod, ['gcash', 'card', 'cash_on_delivery'], true) ||
    !is_string($reservationReference) || mb_strlen($reservationReference) > 32 ||
    ($reservationReference !== '' && !preg_match('/^[A-Za-z0-9-]+$/', $reservationReference))) {
    api_json(422, ['success' => false, 'message' => 'Choose a valid delivery and payment option.']);
}
if ($reservationReference !== '' && $fulfillmentType !== 'resort') {
    api_json(422, ['success' => false, 'message' => 'Food orders linked to a room booking must be delivered at the resort.']);
}
$deliveryZones = menu_order_delivery_zones();
if ($fulfillmentType === 'resort') {
    $deliveryZoneCode = 'resort';
    $deliveryAddress = '';
} elseif (trim($deliveryAddress) === '' || !isset($deliveryZones[$deliveryZoneCode]) ||
    $deliveryZoneCode === 'resort') {
    api_json(422, ['success' => false, 'message' => 'Enter a delivery address and choose a delivery area.']);
}
if ($deliveryZones[$deliveryZoneCode]['fee_pesos'] === null) {
    api_json(422, [
        'success' => false,
        'message' => 'This delivery address needs a staff-confirmed delivery fee. Please contact the resort before checkout.',
    ]);
}
$deliveryFee = (int) $deliveryZones[$deliveryZoneCode]['fee_pesos'];

$items = [];
$subtotal = 0;
$catalogItem = null;
$categoryIds = [
    'Breakfast' => 'breakfast',
    'Pizza' => 'pizza',
    'Pizza Add-ons' => 'pizza_addons',
    'Monthly Specials' => 'specials',
    'Drinks · Fruit Shake' => 'drinks_fruit_shake',
    'Drinks · Fruit Juice' => 'drinks_fruit_juice',
    'Drinks · Coffee & Tea' => 'drinks_coffee_tea',
    'Drinks · Water & Soda' => 'drinks_water_soda',
    'Drinks · Add-ons' => 'drinks_add_ons',
    'Drinks · Classic Cocktails' => 'drinks_classic_cocktails',
    'Drinks · Signature Cocktails' => 'drinks_signature_cocktails',
    'Drinks · Beer' => 'drinks_beer',
    'Drinks · Mocktails' => 'drinks_mocktails',
    'Wines · Red Wine' => 'wines_red_wine',
    'Wines · White Wine' => 'wines_white_wine',
    'Wines · Sparkling Wine' => 'wines_sparkling_wine',
    'Wines · Rosé' => 'wines_rose',
    'Premium Cuts · Premium Cuts' => 'premium_cuts',
    'Premium Cuts · Sides' => 'premium_sides',
    'Crudos' => 'crudos',
    'Salads' => 'salads',
    'Mains' => 'mains',
    'Pasta' => 'pasta',
    'Desserts' => 'desserts',
];
try {
    $pdo = api_database();
    $settings = api_load_system_settings($pdo);
    $catalogItem = $pdo->prepare("
        SELECT display_price
        FROM menu_catalog_items
        WHERE category = :category AND name = :name
            AND order_option = :order_option AND is_active = 1
        ORDER BY id DESC
        LIMIT 1
    ");
} catch (PDOException $exception) {
    api_database_error('Customer Menu Order Catalog API', $exception);
    exit;
}
if (!($pdo instanceof PDO) || !($catalogItem instanceof PDOStatement)) {
    api_json(500, ['success' => false, 'message' => 'The menu catalog could not be loaded. Please try again later.']);
    exit;
}
if (($paymentMethod === 'gcash' && !$settings['gcash_enabled']) ||
    ($paymentMethod === 'card' && !$settings['card_enabled'])) {
    api_json(409, [
        'success' => false,
        'message' => 'That payment method is currently unavailable. Choose another method and try again.',
    ]);
}
$allowedItemFields = ['name', 'category', 'option', 'price', 'quantity'];
foreach ($data['items'] as $index => $item) {
    if ($item instanceof stdClass) {
        $item = get_object_vars($item);
    }
    if (!is_array($item) || array_diff(array_keys($item), $allowedItemFields) !== []) {
        api_json(422, ['success' => false, 'message' => 'Menu item ' . ($index + 1) . ' is invalid.']);
    }
    foreach (['name', 'category', 'price'] as $field) {
        if (!isset($item[$field]) || !is_string($item[$field]) || trim($item[$field]) === '') {
            api_json(422, ['success' => false, 'message' => 'Each item needs a name, category, and displayed price.']);
        }
    }
    $option = $item['option'] ?? '';
    if (!is_string($option) || !is_int($item['quantity'] ?? null)) {
        api_json(422, ['success' => false, 'message' => 'Menu item options or quantity are invalid.']);
    }
    $name = trim($item['name']);
    $category = trim($item['category']);
    $price = trim($item['price']);
    $option = trim($option);
    $quantity = $item['quantity'];
    if (
        mb_strlen($name) > 160 || mb_strlen($category) > 100 ||
        mb_strlen($option) > 80 || mb_strlen($price) > 40 ||
        $quantity < 1 || $quantity > 99
    ) {
        api_json(422, ['success' => false, 'message' => 'Menu item details exceed allowed limits.']);
    }
    $catalogCategory = $categoryIds[$category] ?? null;
    if ($catalogCategory === null) {
        api_json(422, ['success' => false, 'message' => 'This item category is not available for online checkout.']);
    }
    $catalogItem->execute([
        ':category' => $catalogCategory,
        ':name' => $name,
        ':order_option' => trim($option),
    ]);
    $catalogPrice = $catalogItem->fetchColumn();
    $priceMatch = [];
    if (
        !is_string($catalogPrice) ||
        !preg_match('/^(?:PHP\\s+|₱)([0-9,]+)$/u', $catalogPrice, $priceMatch)
    ) {
        api_json(409, [
            'success' => false,
            'message' => $name . ' needs a single confirmed price before online payment is available.',
        ]);
    }
    $catalogPriceAmount = $priceMatch[1] ?? '';
    $canonicalPrice = '₱' . $catalogPriceAmount;
    if (
        !preg_match('/^(?:PHP\s*|₱)([0-9,]+)$/u', $price, $submittedPriceMatch) ||
        str_replace(',', '', $submittedPriceMatch[1] ?? '') !== str_replace(',', '', $catalogPriceAmount)
    ) {
        api_json(409, [
            'success' => false,
            'message' => $name . ' is no longer available at that price. Refresh the menu and review your cart.',
        ]);
    }
    $amount = (int) str_replace(',', '', $catalogPriceAmount);
    if (
        $amount < 1 || $amount > intdiv(1000000000, $quantity) ||
        $subtotal > 1000000000 - $amount * $quantity
    ) {
        api_json(422, ['success' => false, 'message' => 'The order total is too large to process.']);
    }
    $subtotal += $amount * $quantity;
    $items[] = [
        'name' => $name,
        'category' => $category,
        'option' => $option !== '' ? $option : null,
        'price' => $canonicalPrice,
        'amount' => $amount,
        'quantity' => $quantity,
    ];
}

if ($subtotal < 1 || $subtotal > intdiv(PHP_INT_MAX, 160)) {
    api_json(422, ['success' => false, 'message' => 'The order total is too large to process.']);
}
$vat = (int) round($subtotal * $settings['food_vat_basis_points'] / 10000);
$serviceCharge = (int) round($subtotal * $settings['food_service_basis_points'] / 10000);
$total = $subtotal + $vat + $serviceCharge + $deliveryFee;

$paymentProvider = $paymentMethod === 'cash_on_delivery' ? null : api_online_payment_provider();
if ($paymentMethod !== 'cash_on_delivery' &&
    (!$paymentProvider || !api_online_payment_provider_is_configured($paymentProvider) ||
        ($paymentProvider !== 'demo' && !function_exists('curl_init')))) {
    error_log('[Customer Menu Orders API] Online checkout is unavailable; order creation was prevented.');
    api_json(503, [
        'success' => false,
        'message' => 'Secure online checkout is unavailable right now. Your order was not submitted. Please choose cash on delivery or contact the resort.',
    ]);
}
if ($paymentProvider === 'xendit' && $paymentMethod === 'card' && $total < 20) {
    api_json(422, [
        'success' => false,
        'message' => 'Xendit card checkout requires an order total of at least ₱20. Choose GCash or cash on delivery.',
    ]);
}

try {
    $pdo->beginTransaction();
    $reservationId = null;
    if ($reservationReference !== '') {
        $reservationStmt = $pdo->prepare("
            SELECT id, status
            FROM reservations
            WHERE booking_reference = :reference AND user_id = :user_id
            FOR UPDATE
        ");
        $reservationStmt->execute([
            ':reference' => $reservationReference,
            ':user_id' => $user['id'],
        ]);
        $reservation = $reservationStmt->fetch();
        if (!$reservation) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'That room booking could not be found for your account.']);
        }
        if (!in_array($reservation['status'], ['pending_confirmation', 'confirmed', 'checked_in'], true)) {
            $pdo->rollBack();
            api_json(409, [
                'success' => false,
                'message' => 'You can place a linked food order after your room request is submitted and held.',
            ]);
        }
        $reservationId = (int) $reservation['id'];
    }
    $reference = 'TP-MO-' . strtoupper(bin2hex(random_bytes(5)));
    $createOrder = $pdo->prepare("
        INSERT INTO menu_orders (
            order_reference, user_id, reservation_id, customer_note, fulfillment_type, delivery_address,
            delivery_zone, delivery_fee_pesos, payment_method, payment_provider,
            subtotal_pesos, vat_pesos,
            service_charge_pesos, total_pesos, status, payment_status
        ) VALUES (
            :reference, :user_id, :reservation_id, :note, :fulfillment_type, :delivery_address,
            :delivery_zone, :delivery_fee, :payment_method, :payment_provider,
            :subtotal, :vat, :service_charge,
            :total, :status, 'pending'
        )
    ");
    $createOrder->execute([
        ':reference' => $reference,
        ':user_id' => $user['id'],
        ':reservation_id' => $reservationId,
        ':note' => trim($data['note']) !== '' ? trim($data['note']) : null,
        ':fulfillment_type' => $fulfillmentType,
        ':delivery_address' => $fulfillmentType === 'delivery' ? trim($deliveryAddress) : null,
        ':delivery_zone' => $deliveryZoneCode,
        ':delivery_fee' => $deliveryFee,
        ':payment_method' => $paymentMethod,
        ':payment_provider' => $paymentProvider,
        ':subtotal' => $subtotal,
        ':vat' => $vat,
        ':service_charge' => $serviceCharge,
        ':total' => $total,
        ':status' => $paymentMethod === 'cash_on_delivery' ? 'pending_confirmation' : 'pending_payment',
    ]);
    $orderId = (int) $pdo->lastInsertId();

    $createItem = $pdo->prepare("
        INSERT INTO menu_order_items
            (menu_order_id, item_name, category, item_option, display_price, quantity)
        VALUES
            (:order_id, :name, :category, :item_option, :display_price, :quantity)
    ");
    foreach ($items as $item) {
        $createItem->execute([
            ':order_id' => $orderId,
            ':name' => $item['name'],
            ':category' => $item['category'],
            ':item_option' => $item['option'],
            ':display_price' => $item['price'],
            ':quantity' => $item['quantity'],
        ]);
    }
    api_audit($pdo, $user['id'], 'menu_order.created', 'menu_order', (string) $orderId, [
        'order_reference' => $reference,
        'item_count' => count($items),
        'total_pesos' => $total,
        'payment_provider' => $paymentProvider,
        'reservation_reference' => $reservationReference !== '' ? $reservationReference : null,
    ]);
    $pdo->commit();

    api_json(201, [
        'success' => true,
        'order_reference' => $reference,
        'status' => $paymentMethod === 'cash_on_delivery' ? 'pending_confirmation' : 'pending_payment',
        'subtotal_pesos' => $subtotal,
        'vat_pesos' => $vat,
        'service_charge_pesos' => $serviceCharge,
        'delivery_fee_pesos' => $deliveryFee,
        'total_pesos' => $total,
        'payment_method' => $paymentMethod,
        'payment_provider' => $paymentProvider,
        'fulfillment_type' => $fulfillmentType,
        'delivery_address' => $fulfillmentType === 'delivery' ? trim($deliveryAddress) : null,
        'message' => $paymentMethod === 'cash_on_delivery'
            ? 'Your order was saved. Pay the delivery or resort staff when you receive it.'
            : 'Your order was saved. Continue to secure checkout to complete payment.',
    ]);
} catch (PDOException $exception) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Customer Menu Order API', $exception);
}
