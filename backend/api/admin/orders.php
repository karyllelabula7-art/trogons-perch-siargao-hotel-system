<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PATCH'], true)) {
    header('Allow: GET, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$admin = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();

if ($method === 'GET') {
    try {
        $reference = api_query_string('reference');
        $limit = api_query_integer('limit');
        if ($reference !== '' &&
            (mb_strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference))) {
            api_json(422, ['success' => false, 'message' => 'Invalid food order reference.']);
        }
        if (array_key_exists('limit', $_GET) &&
            ($limit === null || $limit < 1 || $limit > 20 || $reference !== '')) {
            api_json(422, ['success' => false, 'message' => 'The order limit must be between 1 and 20 and cannot be combined with a reference.']);
        }
        $ordersSource = $limit === null
            ? 'menu_orders o'
            : '(SELECT * FROM menu_orders ORDER BY created_at DESC, id DESC LIMIT :order_limit) o';
        $where = $limit !== null || $reference === '' ? '' : 'WHERE o.order_reference = :reference';
        $rowLimit = $limit === null ? 'LIMIT 2000' : '';
        $stmt = $pdo->prepare("
            SELECT o.id, o.order_reference, o.user_id, o.customer_note, o.status,
                o.subtotal_pesos, o.vat_pesos, o.service_charge_pesos, o.total_pesos,
                o.payment_status, o.payment_note, o.payment_method, o.payment_provider,
                o.fulfillment_type,
                o.delivery_address, o.delivery_zone, o.delivery_fee_pesos, o.created_at,
                r.booking_reference AS reservation_reference,
                r.room_name_snapshot AS reservation_room_name,
                r.unit_code_snapshot AS reservation_unit_code,
                u.first_name, u.last_name, u.email,
                i.id AS item_id, i.item_name, i.category, i.item_option,
                i.display_price, i.quantity
            FROM $ordersSource
            LEFT JOIN users u ON u.id = o.user_id
            LEFT JOIN reservations r ON r.id = o.reservation_id
            LEFT JOIN menu_order_items i ON i.menu_order_id = o.id
            $where
            ORDER BY o.created_at DESC, o.id DESC, i.id
            $rowLimit
        ");
        if ($limit !== null) {
            $stmt->bindValue(':order_limit', $limit, PDO::PARAM_INT);
        } elseif ($reference !== '') {
            $stmt->bindValue(':reference', $reference, PDO::PARAM_STR);
        }
        $stmt->execute();
        $orders = [];
        foreach ($stmt->fetchAll() as $row) {
            $id = (int) $row['id'];
            if (!isset($orders[$id])) {
                $orders[$id] = [
                    'id' => $id,
                    'order_reference' => $row['order_reference'],
                    'user_id' => (int) $row['user_id'],
                    'customer_name' => trim(($row['first_name'] ?? '') . ' ' . ($row['last_name'] ?? '')) ?: 'Guest account unavailable',
                    'customer_email' => $row['email'] ?? '',
                    'customer_note' => $row['customer_note'],
                    'payment_method' => $row['payment_method'],
                    'payment_provider' => $row['payment_provider'],
                    'fulfillment_type' => $row['fulfillment_type'],
                    'delivery_address' => $row['delivery_address'],
                    'delivery_zone' => $row['delivery_zone'],
                    'delivery_fee_pesos' => (int) $row['delivery_fee_pesos'],
                    'reservation_reference' => $row['reservation_reference'],
                    'reservation_room_name' => $row['reservation_room_name'],
                    'reservation_unit_code' => $row['reservation_unit_code'],
                    'status' => $row['status'],
                    'subtotal_pesos' => $row['subtotal_pesos'] === null ? null : (int) $row['subtotal_pesos'],
                    'vat_pesos' => $row['vat_pesos'] === null ? null : (int) $row['vat_pesos'],
                    'service_charge_pesos' => $row['service_charge_pesos'] === null ? null : (int) $row['service_charge_pesos'],
                    'total_pesos' => $row['total_pesos'] === null ? null : (int) $row['total_pesos'],
                    'payment_status' => $row['payment_status'],
                    'payment_note' => $row['payment_note'],
                    'created_at' => $row['created_at'],
                    'items' => [],
                    'refunds' => [],
                    'verified_refund_pesos' => 0,
                    'pending_refund_pesos' => 0,
                ];
            }
            if ($row['item_id'] !== null) {
                $orders[$id]['items'][] = [
                    'name' => $row['item_name'],
                    'category' => $row['category'],
                    'option' => $row['item_option'],
                    'display_price' => $row['display_price'],
                    'quantity' => (int) $row['quantity'],
                ];
            }
        }
        if ($orders !== []) {
            $placeholders = implode(',', array_fill(0, count($orders), '?'));
            $refundStmt = $pdo->prepare("
                SELECT id, menu_order_id, method, amount_pesos, status,
                    external_reference, note, created_at, verified_at
                FROM menu_order_refunds
                WHERE menu_order_id IN ($placeholders)
                ORDER BY id
            ");
            $refundStmt->execute(array_keys($orders));
            foreach ($refundStmt->fetchAll() as $refund) {
                $orderId = (int) $refund['menu_order_id'];
                $refund['id'] = (int) $refund['id'];
                $refund['amount_pesos'] = (int) $refund['amount_pesos'];
                $orders[$orderId]['refunds'][] = $refund;
                if ($refund['status'] === 'verified') {
                    $orders[$orderId]['verified_refund_pesos'] += $refund['amount_pesos'];
                } elseif ($refund['status'] === 'pending') {
                    $orders[$orderId]['pending_refund_pesos'] += $refund['amount_pesos'];
                }
            }
            foreach ($orders as &$order) {
                $order['refundable_pesos'] = $order['payment_status'] === 'verified'
                    ? max(0, (int) $order['total_pesos'] -
                        $order['verified_refund_pesos'] - $order['pending_refund_pesos'])
                    : 0;
            }
            unset($order);
        }
        api_json(200, ['success' => true, 'orders' => array_values($orders)]);
    } catch (PDOException $exception) {
        api_database_error('Admin Menu Orders API', $exception);
    }
}

$data = api_request_data();
api_reject_unknown_fields($data, ['id', 'status', 'payment_action', 'note']);
api_require_fields($data, ['id']);
if (!is_int($data['id']) || $data['id'] < 1) {
    api_json(422, ['success' => false, 'message' => 'A valid order id is required.']);
}
if (array_key_exists('payment_action', $data)) {
    api_require_fields($data, ['payment_action', 'note']);
    if ($data['payment_action'] !== 'collect_cash' || !is_string($data['note']) ||
        trim($data['note']) === '' || mb_strlen(trim($data['note'])) > 500) {
        api_json(422, ['success' => false, 'message' => 'A valid cash-collection action and note are required.']);
    }

    try {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("
            SELECT status, payment_status, payment_method
            FROM menu_orders WHERE id = :id FOR UPDATE
        ");
        $stmt->execute([':id' => $data['id']]);
        $order = $stmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Menu order not found.']);
        }
        if ($order['payment_method'] !== 'cash_on_delivery' ||
            $order['payment_status'] !== 'pending' || $order['status'] === 'cancelled') {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'This order does not have uncollected COD payment.']);
        }
        $pdo->prepare("
            UPDATE menu_orders
            SET payment_status = 'verified', payment_note = :note, paid_at = UTC_TIMESTAMP()
            WHERE id = :id AND payment_status = 'pending'
        ")->execute([':note' => trim($data['note']), ':id' => $data['id']]);
        api_audit($pdo, $admin['id'], 'menu_order.cash_collected', 'menu_order', (string) $data['id'], [
            'payment_method' => 'cash_on_delivery',
            'note' => trim($data['note']),
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Cash collection recorded.']);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Menu Order Cash Collection API', $exception);
    }
}
api_require_fields($data, ['status']);
if (!is_string($data['status'])) {
    api_json(422, ['success' => false, 'message' => 'A valid order status is required.']);
}
$transitions = [
    'pending_payment' => ['cancelled'],
    'paid' => ['confirmed', 'cancelled'],
    'pending_confirmation' => ['confirmed', 'cancelled'],
    'confirmed' => ['preparing', 'cancelled'],
    'preparing' => ['ready', 'cancelled'],
    'ready' => ['completed', 'cancelled'],
    'completed' => [],
    'cancelled' => [],
];

try {
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('
        SELECT status, payment_status, payment_method, checkout_url
        FROM menu_orders WHERE id = :id FOR UPDATE
    ');
    $stmt->execute([':id' => $data['id']]);
    $current = $stmt->fetch();
    if (!$current) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Menu order not found.']);
    }
    $currentStatus = $current['status'];
    if ($data['status'] === 'cancelled' && $currentStatus === 'pending_payment' &&
        $current['payment_status'] === 'pending' &&
        $current['checkout_url'] !== null && $current['checkout_url'] !== '') {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'This order cannot be cancelled while a payment checkout is in progress.']);
    }
    if (in_array($data['status'], ['confirmed', 'preparing', 'ready', 'completed'], true) &&
        $current['payment_status'] !== 'verified' && $current['payment_method'] !== 'cash_on_delivery') {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Only verified paid food orders can be prepared or completed.']);
    }
    if (!in_array($data['status'], $transitions[$currentStatus] ?? [], true)) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'This order status transition is not allowed.']);
    }
    $update = $pdo->prepare('UPDATE menu_orders SET status = :status WHERE id = :id');
    $update->execute([':status' => $data['status'], ':id' => $data['id']]);
    api_audit($pdo, $admin['id'], 'menu_order.status_changed', 'menu_order', (string) $data['id'], [
        'from_status' => $currentStatus,
        'to_status' => $data['status'],
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'message' => 'Order status updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Menu Order Update API', $exception);
}
