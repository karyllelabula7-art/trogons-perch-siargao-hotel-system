<?php

require_once __DIR__ . '/../shared/xendit-payment-session.php';

api_require_method('POST');
$expectedToken = getenv('XENDIT_WEBHOOK_TOKEN');
$callbackToken = $_SERVER['HTTP_X_CALLBACK_TOKEN'] ?? '';
if (!api_xendit_checkout_is_configured() || !is_string($expectedToken) || $expectedToken === '') {
    error_log('[Xendit Webhook] Missing or invalid webhook configuration.');
    api_json(503, ['success' => false, 'message' => 'Webhook is not configured.']);
}
if (!is_string($callbackToken) || !hash_equals($expectedToken, $callbackToken)) {
    api_json(401, ['success' => false, 'message' => 'Invalid webhook credentials.']);
}

$rawBody = file_get_contents('php://input');
$event = json_decode($rawBody, true);
if (!is_array($event)) {
    api_json(400, ['success' => false, 'message' => 'Invalid webhook payload.']);
}

$eventType = $event['event'] ?? '';
$data = $event['data'] ?? null;
if (!is_array($data)) {
    api_json(400, ['success' => false, 'message' => 'Invalid webhook payload.']);
}
if (!in_array($eventType, ['payment_session.completed', 'payment_session.expired'], true)) {
    api_json(200, ['success' => true, 'received' => true]);
}

$sessionId = $data['payment_session_id'] ?? $data['id'] ?? '';
$reference = $data['reference_id'] ?? '';
$status = $data['status'] ?? '';
$amount = $data['amount'] ?? null;
$currency = $data['currency'] ?? '';
if (!is_string($sessionId) || !is_string($reference) ||
    !preg_match('/^[A-Za-z0-9_-]{8,160}$/', $sessionId) ||
    strlen($reference) > 64 || !preg_match('/^[A-Za-z0-9-]+$/', $reference)) {
    api_json(422, ['success' => false, 'message' => 'The payment session details are invalid.']);
}

try {
    $pdo = api_database();
    $session = api_xendit_retrieve_session($sessionId, $reference);
    if ($eventType === 'payment_session.completed') {
        $eventPaymentId = $data['payment_id'] ?? null;
        $sessionPaymentId = $session['payment_id'];
        if ($status !== 'COMPLETED' || $currency !== 'PHP' ||
            !is_int($amount) || $session['status'] !== 'COMPLETED' ||
            $session['currency'] !== $currency || $session['amount_pesos'] !== $amount ||
            !is_string($eventPaymentId) || $eventPaymentId === '' ||
            (is_string($sessionPaymentId) && $sessionPaymentId !== $eventPaymentId)) {
            api_json(422, ['success' => false, 'message' => 'The completed payment session did not match Xendit.']);
        }
        $result = api_apply_xendit_paid_session($pdo, $reference, $sessionId, [
            'payment_id' => is_string($sessionPaymentId) ? $sessionPaymentId : $eventPaymentId,
            'amount_pesos' => $session['amount_pesos'],
            'currency' => $session['currency'],
        ]);
        api_json(200, [
            'success' => true,
            'received' => true,
            'manual_review' => $result['manual_review'],
        ]);
    }

    if ($status !== 'EXPIRED' || $session['status'] !== 'EXPIRED') {
        api_json(422, ['success' => false, 'message' => 'The expired payment session did not match Xendit.']);
    }

    $pdo->beginTransaction();
    if (str_starts_with($reference, 'TP-MO-')) {
        $stmt = $pdo->prepare("
            SELECT id, payment_status, payment_reference
            FROM menu_orders
            WHERE order_reference = :reference AND payment_provider = 'xendit'
            FOR UPDATE
        ");
        $stmt->execute([':reference' => $reference]);
        $order = $stmt->fetch();
        if ($order && $order['payment_status'] === 'pending' &&
            is_string($order['payment_reference']) &&
            hash_equals($order['payment_reference'], $sessionId)) {
            $pdo->prepare("
                UPDATE menu_orders
                SET payment_note = 'Xendit payment session expired',
                    payment_reference = NULL, checkout_url = NULL
                WHERE id = :id AND payment_status = 'pending'
            ")->execute([':id' => $order['id']]);
        }
    } else {
        $stmt = $pdo->prepare("
            SELECT p.id, p.status, p.external_reference
            FROM payments AS p
            INNER JOIN reservations AS r ON r.id = p.reservation_id
            WHERE r.booking_reference = :reference
                AND p.entry_type = 'payment'
                AND p.method IN ('card_xendit', 'gcash_xendit')
            ORDER BY p.id DESC
            LIMIT 1
            FOR UPDATE
        ");
        $stmt->execute([':reference' => $reference]);
        $payment = $stmt->fetch();
        if ($payment && $payment['status'] === 'pending' &&
            is_string($payment['external_reference']) &&
            hash_equals($payment['external_reference'], $sessionId)) {
            $pdo->prepare("
                UPDATE payments
                SET status = 'failed', external_reference = NULL,
                    checkout_url = NULL, note = 'Xendit payment session expired'
                WHERE id = :id AND status = 'pending'
            ")->execute([':id' => $payment['id']]);
        }
    }
    $pdo->commit();
    api_json(200, ['success' => true, 'received' => true]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Xendit Webhook', $exception);
} catch (RuntimeException $exception) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[Xendit Webhook] ' . $exception->getMessage());
    api_json(502, ['success' => false, 'message' => 'Xendit payment verification is temporarily unavailable.']);
}
