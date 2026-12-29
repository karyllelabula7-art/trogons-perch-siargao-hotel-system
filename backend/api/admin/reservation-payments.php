<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['POST', 'PATCH'], true)) {
    header('Allow: POST, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$admin = api_require_admin_write();
$pdo = api_database();
$allowedMethods = [
    'cash_on_arrival',
    'cash',
    'card_paymongo',
    'gcash_paymongo',
    'paymaya_paymongo',
    'grabpay_paymongo',
    'shopeepay_paymongo',
    'card_xendit',
    'gcash_xendit',
];

if ($method === 'POST') {
    $data = api_request_data();
    api_reject_unknown_fields($data, [
        'reference', 'entry_type', 'method', 'amount_pesos', 'external_reference', 'note',
    ]);
    api_require_fields($data, ['reference', 'entry_type', 'method', 'amount_pesos', 'note']);
    $reference = api_body_string($data, 'reference');
    $entryType = api_body_string($data, 'entry_type');
    $paymentMethod = api_body_string($data, 'method');
    $amount = api_body_integer($data, 'amount_pesos');
    $externalReference = api_body_string($data, 'external_reference', false);
    $note = api_body_string($data, 'note');
    if (mb_strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference) ||
        !in_array($entryType, ['payment', 'refund'], true) ||
        !in_array($paymentMethod, $allowedMethods, true) ||
        $amount < 1 || $amount > 1000000000 ||
        mb_strlen((string) $externalReference) > 160 || mb_strlen($note) > 500) {
        api_json(422, ['success' => false, 'message' => 'One or more payment details are invalid.']);
    }
    if ($entryType === 'payment' && $paymentMethod !== 'cash_on_arrival') {
        api_json(422, [
            'success' => false,
            'message' => 'Only cash collected at the property can be manually recorded as a payment.',
        ]);
    }

    try {
        $pdo->beginTransaction();
        $reservationStmt = $pdo->prepare("
            SELECT id, total_pesos, status
            FROM reservations
            WHERE booking_reference = :reference
            FOR UPDATE
        ");
        $reservationStmt->execute([':reference' => $reference]);
        $reservation = $reservationStmt->fetch();
        if (!$reservation) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Reservation not found.']);
        }

        $ledgerStmt = $pdo->prepare("
            SELECT
                COALESCE(SUM(CASE
                    WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                    WHEN entry_type = 'refund' AND status = 'verified' THEN -amount_pesos
                    ELSE 0
                END), 0) AS net_paid,
                COALESCE(SUM(CASE
                    WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                    ELSE 0
                END), 0) AS verified_payments,
                COALESCE(SUM(CASE
                    WHEN entry_type = 'refund' AND status IN ('verified', 'pending') THEN amount_pesos
                    ELSE 0
                END), 0) AS reserved_refunds
            FROM payments
            WHERE reservation_id = :reservation_id
        ");
        $ledgerStmt->execute([':reservation_id' => $reservation['id']]);
        $ledger = $ledgerStmt->fetch();
        $netPaid = (int) $ledger['net_paid'];
        $outstanding = max(0, (int) $reservation['total_pesos'] - $netPaid);

        if ($entryType === 'payment') {
            if (!in_array($reservation['status'], ['confirmed', 'checked_in', 'completed'], true)) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'Cash can only be collected for a confirmed reservation.']);
            }
            if ($amount > $outstanding || $outstanding === 0) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'The amount exceeds the remaining reservation balance.']);
            }

            $pendingStmt = $pdo->prepare("
                SELECT id
                FROM payments
                WHERE reservation_id = :reservation_id
                    AND entry_type = 'payment'
                    AND method = 'cash_on_arrival'
                    AND status = 'pending'
                ORDER BY id DESC
                LIMIT 1
                FOR UPDATE
            ");
            $pendingStmt->execute([':reservation_id' => $reservation['id']]);
            $pendingId = $pendingStmt->fetchColumn();

            if ($amount === $outstanding && $pendingId !== false) {
                $paymentId = (int) $pendingId;
                $pdo->prepare("
                    UPDATE payments
                    SET amount_pesos = :amount, status = 'verified',
                        external_reference = :external_reference, note = :note,
                        verified_by = :admin_id, verified_at = UTC_TIMESTAMP()
                    WHERE id = :id
                ")->execute([
                    ':amount' => $amount,
                    ':external_reference' => $externalReference,
                    ':note' => $note,
                    ':admin_id' => $admin['id'],
                    ':id' => $paymentId,
                ]);
            } else {
                $remaining = $outstanding - $amount;
                if ($pendingId !== false) {
                    $pdo->prepare("
                        UPDATE payments
                        SET amount_pesos = :remaining, note = 'Remaining cash due at property'
                        WHERE id = :id
                    ")->execute([':remaining' => $remaining, ':id' => $pendingId]);
                }

                $pdo->prepare("
                    INSERT INTO payments (
                        reservation_id, entry_type, method, amount_pesos, status,
                        external_reference, note, recorded_by, verified_by, verified_at
                    ) VALUES (
                        :reservation_id, 'payment', 'cash_on_arrival', :amount, 'verified',
                        :external_reference, :note, :admin_id, :admin_id, UTC_TIMESTAMP()
                    )
                ")->execute([
                    ':reservation_id' => $reservation['id'],
                    ':amount' => $amount,
                    ':external_reference' => $externalReference,
                    ':note' => $note,
                    ':admin_id' => $admin['id'],
                ]);
                $paymentId = (int) $pdo->lastInsertId();

                if ($remaining > 0 && $pendingId === false) {
                    $pdo->prepare("
                        INSERT INTO payments
                            (reservation_id, entry_type, method, amount_pesos, status, note)
                        VALUES
                            (:reservation_id, 'payment', 'cash_on_arrival', :amount, 'pending',
                                'Remaining cash due at property')
                    ")->execute([
                        ':reservation_id' => $reservation['id'],
                        ':amount' => $remaining,
                    ]);
                }
            }

            api_audit($pdo, $admin['id'], 'reservation.payment_collected', 'reservation', $reference, [
                'payment_id' => $paymentId,
                'amount_pesos' => $amount,
                'method' => 'cash_on_arrival',
                'remaining_balance_pesos' => $outstanding - $amount,
                'note' => $note,
            ]);
            $pdo->commit();
            api_json(201, ['success' => true, 'id' => $paymentId, 'message' => 'Cash collection recorded.']);
        }

        $refundable = max(0, (int) $ledger['verified_payments'] - (int) $ledger['reserved_refunds']);
        if ($amount > $refundable || $refundable === 0) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The refund exceeds the amount paid or already reserved for refunds.']);
        }
        $pdo->prepare("
            INSERT INTO payments (
                reservation_id, entry_type, method, amount_pesos, status,
                external_reference, note, recorded_by
            ) VALUES (
                :reservation_id, 'refund', :method, :amount, 'pending',
                :external_reference, :note, :admin_id
            )
        ")->execute([
            ':reservation_id' => $reservation['id'],
            ':method' => $paymentMethod,
            ':amount' => $amount,
            ':external_reference' => $externalReference,
            ':note' => $note,
            ':admin_id' => $admin['id'],
        ]);
        $paymentId = (int) $pdo->lastInsertId();
        api_audit($pdo, $admin['id'], 'reservation.refund_recorded', 'reservation', $reference, [
            'payment_id' => $paymentId,
            'amount_pesos' => $amount,
            'method' => $paymentMethod,
            'status' => 'pending',
            'note' => $note,
        ]);
        $pdo->commit();
        api_json(201, [
            'success' => true,
            'id' => $paymentId,
            'message' => 'Refund recorded as pending. Verify it only after the funds have actually been returned.',
        ]);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Reservation Payment API', $exception);
    }
}

$data = api_request_data();
api_reject_unknown_fields($data, ['id', 'status', 'note']);
api_require_fields($data, ['id', 'status', 'note']);
$paymentId = api_body_integer($data, 'id');
$status = api_body_string($data, 'status');
$note = api_body_string($data, 'note');
if ($paymentId < 1 || !in_array($status, ['verified', 'failed'], true) ||
    mb_strlen($note) > 500) {
    api_json(422, ['success' => false, 'message' => 'The refund status update is invalid.']);
}

try {
    $pdo->beginTransaction();
    $referenceStmt = $pdo->prepare('SELECT reservation_id FROM payments WHERE id = :id');
    $referenceStmt->execute([':id' => $paymentId]);
    $reservationId = $referenceStmt->fetchColumn();
    if ($reservationId === false) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Payment record not found.']);
    }
    $pdo->prepare('SELECT id FROM reservations WHERE id = :id FOR UPDATE')
        ->execute([':id' => $reservationId]);
    $stmt = $pdo->prepare("
        SELECT p.entry_type, p.status, p.amount_pesos, r.booking_reference
        FROM payments AS p
        JOIN reservations AS r ON r.id = p.reservation_id
        WHERE p.id = :id
        FOR UPDATE
    ");
    $stmt->execute([':id' => $paymentId]);
    $payment = $stmt->fetch();
    if (!$payment || $payment['entry_type'] !== 'refund') {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Pending refund record not found.']);
    }
    if ($payment['status'] !== 'pending') {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Only a pending refund can be updated.']);
    }

    if ($status === 'verified') {
        $ledgerStmt = $pdo->prepare("
            SELECT
                COALESCE(SUM(CASE
                    WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                    ELSE 0
                END), 0) AS verified_payments,
                COALESCE(SUM(CASE
                    WHEN entry_type = 'refund' AND status = 'verified' THEN amount_pesos
                    WHEN entry_type = 'refund' AND status = 'pending' AND id <> :payment_id THEN amount_pesos
                    ELSE 0
                END), 0) AS reserved_refunds
            FROM payments
            WHERE reservation_id = :reservation_id
        ");
        $ledgerStmt->execute([
            ':payment_id' => $paymentId,
            ':reservation_id' => $reservationId,
        ]);
        $ledger = $ledgerStmt->fetch();
        if ((int) $payment['amount_pesos'] >
            (int) $ledger['verified_payments'] - (int) $ledger['reserved_refunds']) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The verified refund total would exceed collected payments.']);
        }
    }

    $pdo->prepare("
        UPDATE payments
        SET status = :status, note = :note, verified_by = :admin_id,
            verified_at = CASE WHEN :verified_status = 'verified' THEN UTC_TIMESTAMP() ELSE NULL END
        WHERE id = :id
    ")->execute([
        ':status' => $status,
        ':note' => $note,
        ':admin_id' => $status === 'verified' ? $admin['id'] : null,
        ':verified_status' => $status,
        ':id' => $paymentId,
    ]);
    api_audit($pdo, $admin['id'], 'reservation.refund_status_changed', 'reservation', $payment['booking_reference'], [
        'payment_id' => $paymentId,
        'from_status' => 'pending',
        'to_status' => $status,
        'note' => $note,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'message' => 'Refund status updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Reservation Refund Update API', $exception);
}
