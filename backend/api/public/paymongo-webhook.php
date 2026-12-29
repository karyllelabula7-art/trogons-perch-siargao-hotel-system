<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('POST');
$webhookSecret = getenv('PAYMONGO_WEBHOOK_SECRET');
$mode = getenv('PAYMONGO_MODE') ?: 'test';
$signatureHeader = $_SERVER['HTTP_PAYMONGO_SIGNATURE'] ?? '';
if (!is_string($webhookSecret) || $webhookSecret === '' ||
    !is_string($signatureHeader) || $signatureHeader === '' ||
    !api_payment_environment_is_valid($mode)) {
    error_log('[PayMongo Webhook] Missing or invalid webhook configuration.');
    api_json(503, ['success' => false, 'message' => 'Webhook is not configured.']);
}

$rawBody = file_get_contents('php://input');
$signatureParts = [];
foreach (explode(',', $signatureHeader) as $part) {
    $separator = strpos($part, '=');
    if ($separator !== false) {
        $signatureParts[trim(substr($part, 0, $separator))] = trim(substr($part, $separator + 1));
    }
}
$timestamp = $signatureParts['t'] ?? '';
$signature = $signatureParts[$mode === 'live' ? 'li' : 'te'] ?? '';
$expectedSignature = hash_hmac('sha256', $timestamp . '.' . $rawBody, $webhookSecret);
if ($timestamp === '' || $signature === '' || !hash_equals($expectedSignature, $signature)) {
    api_json(401, ['success' => false, 'message' => 'Invalid webhook signature.']);
}

$event = json_decode($rawBody, true);
if (!is_array($event)) {
    api_json(400, ['success' => false, 'message' => 'Invalid webhook payload.']);
}

$eventData = $event['data'] ?? [];
$eventType = $eventData['type'] ?? '';
if ($eventType !== 'checkout_session.payment.paid') {
    api_json(200, ['success' => true, 'received' => true]);
}

$checkoutSession = $eventData['data'] ?? [];
$sessionId = $checkoutSession['id'] ?? '';
$attributes = $checkoutSession['attributes'] ?? [];
$reference = $attributes['reference_number'] ?? '';
$liveMode = $eventData['livemode'] ?? $attributes['livemode'] ?? null;
if (!is_bool($liveMode) || $liveMode !== ($mode === 'live')) {
    api_json(401, ['success' => false, 'message' => 'Webhook mode does not match server configuration.']);
}
$paidPayment = null;
foreach (is_array($attributes['payments'] ?? null) ? $attributes['payments'] : [] as $candidate) {
    if (($candidate['attributes']['status'] ?? '') === 'paid') {
        $paidPayment = $candidate;
        break;
    }
}
if (!is_string($sessionId) || $sessionId === '' ||
    !is_string($reference) || $reference === '' || !is_array($paidPayment)) {
    api_json(422, ['success' => false, 'message' => 'The paid checkout session is incomplete.']);
}
$paidAttributes = $paidPayment['attributes'] ?? [];
$expectedPesos = isset($paidAttributes['net_amount'])
    ? (int) floor(((int) $paidAttributes['net_amount']) / 100)
    : -1;
$currency = $paidAttributes['currency'] ?? '';
if ($currency !== 'PHP') {
    api_json(422, ['success' => false, 'message' => 'Unexpected payment currency.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    if (str_starts_with($reference, 'TP-MO-')) {
        $menuOrderStmt = $pdo->prepare("
            SELECT id, total_pesos, status, payment_status, payment_reference
            FROM menu_orders
            WHERE order_reference = :reference
            FOR UPDATE
        ");
        $menuOrderStmt->execute([':reference' => $reference]);
        $menuOrder = $menuOrderStmt->fetch();
        if (!$menuOrder || !hash_equals((string) $menuOrder['payment_reference'], $sessionId)) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Food checkout session not found.']);
        }
        if ($menuOrder['payment_status'] === 'verified') {
            $pdo->commit();
            api_json(200, ['success' => true, 'received' => true]);
        }

        $paidAmount = $paidAttributes['amount'] ?? null;
        $amountMatches = is_int($paidAmount) &&
            $paidAmount === (int) $menuOrder['total_pesos'] * 100;
        if (!$amountMatches) {
            error_log('[PayMongo Webhook] Food order payment amount did not match ' . $reference . '.');
            $pdo->prepare("
                UPDATE menu_orders
                SET payment_status = 'failed',
                    payment_note = 'PayMongo amount mismatch; manual review required'
                WHERE id = :id
            ")->execute([':id' => $menuOrder['id']]);
            $pdo->commit();
            api_json(200, ['success' => true, 'received' => true]);
        }

        $pdo->prepare("
            UPDATE menu_orders
            SET status = 'paid', payment_status = 'verified',
                payment_note = :payment_note, paid_at = UTC_TIMESTAMP()
            WHERE id = :id AND status = 'pending_payment'
        ")->execute([
            ':payment_note' => is_string($paidPayment['id'] ?? null)
                ? 'PayMongo payment ' . $paidPayment['id']
                : 'PayMongo payment verified',
            ':id' => $menuOrder['id'],
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'received' => true]);
    }

    $stmt = $pdo->prepare("
        SELECT p.id AS payment_id, p.status AS payment_status,
            p.amount_pesos, p.external_reference, r.id AS reservation_id,
            r.status AS reservation_status, r.total_pesos, r.user_id,
            r.unit_id, r.check_in, r.check_out, r.hold_expires_at
        FROM payments AS p
        INNER JOIN reservations AS r ON r.id = p.reservation_id
        WHERE r.booking_reference = :reference
            AND p.entry_type = 'payment'
        ORDER BY p.id DESC
        LIMIT 1
        FOR UPDATE
    ");
    $stmt->execute([':reference' => $reference]);
    $record = $stmt->fetch();
    if (!$record || !hash_equals((string) $record['external_reference'], $sessionId)) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Checkout session not found.']);
    }
    if ($record['payment_status'] === 'verified') {
        $pdo->commit();
        api_json(200, ['success' => true, 'received' => true]);
    }

    $amountMatches = (int) $record['total_pesos'] === $expectedPesos &&
        (int) $record['amount_pesos'] === $expectedPesos;
    $holdIsActive = $record['reservation_status'] === 'pending_payment' &&
        $record['hold_expires_at'] !== null &&
        strtotime($record['hold_expires_at'] . ' UTC') > time();
    $canConfirm = $record['reservation_status'] === 'confirmed';
    $statusBeforeConfirmation = $record['reservation_status'];

    if (!$canConfirm && $amountMatches && $holdIsActive) {
        $canConfirm = true;
    } elseif (!$canConfirm && $amountMatches &&
        in_array($record['reservation_status'], ['pending_payment', 'expired'], true) &&
        $record['check_in'] > (new DateTimeImmutable('today', new DateTimeZone('Asia/Manila')))->format('Y-m-d')) {
        $unitLockStmt = $pdo->prepare('SELECT id FROM accommodation_units WHERE id = :id AND status = \'active\' FOR UPDATE');
        $unitLockStmt->execute([':id' => $record['unit_id']]);
        $unitAvailable = (bool) $unitLockStmt->fetchColumn();
        if ($unitAvailable) {
            $conflictStmt = $pdo->prepare("
                SELECT EXISTS (
                    SELECT 1 FROM availability_blocks AS b
                    WHERE b.unit_id = :block_unit
                        AND b.is_active = 1
                        AND b.starts_on < :block_check_out
                        AND b.ends_on > :block_check_in
                ) OR EXISTS (
                    SELECT 1 FROM reservations AS r
                    WHERE r.unit_id = :reservation_unit
                        AND r.id <> :reservation_id
                        AND r.check_in < :reservation_check_out
                        AND COALESCE(r.actual_check_out, r.check_out) > :reservation_check_in
                        AND (
                            r.status IN ('pending_confirmation','confirmed','checked_in','completed')
                            OR (r.status = 'pending_payment'
                                AND r.hold_expires_at > UTC_TIMESTAMP())
                        )
                )
            ");
            $conflictStmt->execute([
                ':block_unit' => $record['unit_id'],
                ':block_check_out' => $record['check_out'],
                ':block_check_in' => $record['check_in'],
                ':reservation_unit' => $record['unit_id'],
                ':reservation_id' => $record['reservation_id'],
                ':reservation_check_out' => $record['check_out'],
                ':reservation_check_in' => $record['check_in'],
            ]);
            $canConfirm = !(bool) $conflictStmt->fetchColumn();
        }
        if ($record['reservation_status'] === 'pending_payment') {
            $statusBeforeConfirmation = 'pending_payment';
        }
    }

    $paymentNote = is_string($paidPayment['id'] ?? null)
        ? 'PayMongo payment ' . $paidPayment['id']
        : 'PayMongo payment verified';
    if (!$amountMatches) {
        $paymentNote .= '; amount mismatch requires manual review';
        error_log('[PayMongo Webhook] Payment amount did not match reservation ' . $reference . '.');
    } elseif (!$canConfirm) {
        $paymentNote .= '; payment received after hold and inventory requires manual review';
        error_log('[PayMongo Webhook] Late payment requires inventory or refund review for ' . $reference . '.');
    }

    $paymentId = $paidPayment['id'] ?? '';
    $updatePaymentStmt = $pdo->prepare("
        UPDATE payments
        SET status = 'verified', verified_at = UTC_TIMESTAMP(),
            note = :note
        WHERE id = :id AND status = 'pending'
    ");
    $updatePaymentStmt->execute([
        ':note' => $paymentNote,
        ':id' => $record['payment_id'],
    ]);
    if ($canConfirm && $record['reservation_status'] !== 'confirmed') {
        $updateReservationStmt = $pdo->prepare("
            UPDATE reservations
            SET status = 'pending_confirmation', hold_expires_at = NULL
            WHERE id = :id AND status IN ('pending_payment','expired')
        ");
        $updateReservationStmt->execute([':id' => $record['reservation_id']]);
        $historyStmt = $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, :from_status, 'pending_confirmation', NULL,
                'PayMongo payment verified; awaiting admin confirmation')
        ");
        $historyStmt->execute([
            ':reservation_id' => $record['reservation_id'],
            ':from_status' => $statusBeforeConfirmation,
        ]);
    }
    $pdo->commit();
    api_json(200, ['success' => true, 'received' => true]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('PayMongo Webhook', $exception);
}
