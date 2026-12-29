<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['POST', 'PATCH'], true)) {
    header('Allow: POST, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$admin = api_require_admin_write();
$pdo = api_database();

if ($method === 'POST') {
    $data = api_request_data();
    api_reject_unknown_fields($data, ['reference', 'amount_pesos', 'method', 'external_reference', 'note']);
    api_require_fields($data, ['reference', 'amount_pesos', 'method', 'note']);
    $reference = api_body_string($data, 'reference');
    $amount = api_body_integer($data, 'amount_pesos');
    $refundMethod = api_body_string($data, 'method');
    $externalReference = api_body_string($data, 'external_reference', false);
    $note = api_body_string($data, 'note');
    if (strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference) ||
        $amount < 1 || $amount > 1000000000 ||
        !in_array($refundMethod, [
            'cash',
            'gcash_paymongo',
            'card_paymongo',
            'gcash_xendit',
            'card_xendit',
        ], true) ||
        mb_strlen((string) $externalReference) > 160 || mb_strlen($note) > 500) {
        api_json(422, ['success' => false, 'message' => 'One or more food order refund details are invalid.']);
    }

    try {
        $pdo->beginTransaction();
        $orderStmt = $pdo->prepare("
            SELECT id, total_pesos, payment_status
            FROM menu_orders
            WHERE order_reference = :reference
            FOR UPDATE
        ");
        $orderStmt->execute([':reference' => $reference]);
        $order = $orderStmt->fetch();
        if (!$order) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Food order not found.']);
        }
        if ($order['payment_status'] !== 'verified' || $order['total_pesos'] === null) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'Only a verified paid food order can be refunded.']);
        }

        $refundStmt = $pdo->prepare("
            SELECT COALESCE(SUM(amount_pesos), 0)
            FROM menu_order_refunds
            WHERE menu_order_id = :order_id AND status IN ('verified', 'pending')
        ");
        $refundStmt->execute([':order_id' => $order['id']]);
        $available = max(0, (int) $order['total_pesos'] - (int) $refundStmt->fetchColumn());
        if ($amount > $available || $available === 0) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The refund exceeds the paid amount or refunds already in progress.']);
        }

        $pdo->prepare("
            INSERT INTO menu_order_refunds (
                menu_order_id, method, amount_pesos, status, external_reference, note, recorded_by
            ) VALUES (
                :order_id, :method, :amount, 'pending', :external_reference, :note, :admin_id
            )
        ")->execute([
            ':order_id' => $order['id'],
            ':method' => $refundMethod,
            ':amount' => $amount,
            ':external_reference' => $externalReference,
            ':note' => $note,
            ':admin_id' => $admin['id'],
        ]);
        $refundId = (int) $pdo->lastInsertId();
        api_audit($pdo, $admin['id'], 'menu_order.refund_recorded', 'menu_order', $reference, [
            'refund_id' => $refundId,
            'amount_pesos' => $amount,
            'method' => $refundMethod,
            'status' => 'pending',
            'note' => $note,
        ]);
        $pdo->commit();
        api_json(201, [
            'success' => true,
            'id' => $refundId,
            'message' => 'Refund saved as pending. Verify it only after the funds have actually been returned.',
        ]);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Food Order Refund API', $exception);
    }
}

$data = api_request_data();
api_reject_unknown_fields($data, ['id', 'status', 'note']);
api_require_fields($data, ['id', 'status', 'note']);
$refundId = api_body_integer($data, 'id');
$status = api_body_string($data, 'status');
$note = api_body_string($data, 'note');
if ($refundId < 1 || !in_array($status, ['verified', 'failed'], true) || mb_strlen($note) > 500) {
    api_json(422, ['success' => false, 'message' => 'The food order refund status update is invalid.']);
}

try {
    $pdo->beginTransaction();
    $orderIdStmt = $pdo->prepare('SELECT menu_order_id FROM menu_order_refunds WHERE id = :id');
    $orderIdStmt->execute([':id' => $refundId]);
    $orderId = $orderIdStmt->fetchColumn();
    if ($orderId === false) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Refund record not found.']);
    }
    $orderStmt = $pdo->prepare('SELECT id, order_reference, total_pesos, payment_status FROM menu_orders WHERE id = :id FOR UPDATE');
    $orderStmt->execute([':id' => $orderId]);
    $order = $orderStmt->fetch();
    $refundStmt = $pdo->prepare("
        SELECT id, amount_pesos, status
        FROM menu_order_refunds
        WHERE id = :id AND menu_order_id = :order_id
        FOR UPDATE
    ");
    $refundStmt->execute([':id' => $refundId, ':order_id' => $orderId]);
    $refund = $refundStmt->fetch();
    if (!$order || !$refund) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Refund record not found.']);
    }
    if ($refund['status'] !== 'pending') {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Only a pending refund can be updated.']);
    }

    if ($status === 'verified') {
        $reservedStmt = $pdo->prepare("
            SELECT COALESCE(SUM(amount_pesos), 0)
            FROM menu_order_refunds
            WHERE menu_order_id = :order_id
                AND status IN ('verified', 'pending')
                AND id <> :refund_id
        ");
        $reservedStmt->execute([':order_id' => $orderId, ':refund_id' => $refundId]);
        $remaining = (int) $order['total_pesos'] - (int) $reservedStmt->fetchColumn();
        if ($order['payment_status'] !== 'verified' || (int) $refund['amount_pesos'] > $remaining) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The refund total would exceed verified food order payments.']);
        }
    }

    $pdo->prepare("
        UPDATE menu_order_refunds
        SET status = :status, note = :note, verified_by = :admin_id,
            verified_at = CASE WHEN :verified_status = 'verified' THEN UTC_TIMESTAMP() ELSE NULL END
        WHERE id = :id
    ")->execute([
        ':status' => $status,
        ':note' => $note,
        ':admin_id' => $status === 'verified' ? $admin['id'] : null,
        ':verified_status' => $status,
        ':id' => $refundId,
    ]);
    api_audit($pdo, $admin['id'], 'menu_order.refund_status_changed', 'menu_order', $order['order_reference'], [
        'refund_id' => $refundId,
        'from_status' => 'pending',
        'to_status' => $status,
        'note' => $note,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'message' => 'Food order refund status updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Food Order Refund Update API', $exception);
}
