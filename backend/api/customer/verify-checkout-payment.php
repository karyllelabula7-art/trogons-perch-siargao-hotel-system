<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/paymongo-checkout.php';
require_once __DIR__ . '/../shared/xendit-payment-session.php';

api_require_method('POST');
$user = api_require_role('guest');

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'Your session expired. Refresh the page and try again.']);
}

$input = api_request_data();
api_reject_unknown_fields($input, ['reference']);
$reference = trim((string) ($input['reference'] ?? ''));
if ($reference === '' || strlen($reference) > 32 ||
    !preg_match('/^[A-Za-z0-9-]+$/', $reference)) {
    api_json(422, ['success' => false, 'message' => 'A valid payment reference is required.']);
}

try {
    $pdo = api_database();
    $isMenuOrder = str_starts_with($reference, 'TP-MO-');

    if ($isMenuOrder) {
        $stmt = $pdo->prepare("
            SELECT id, order_reference, total_pesos, status, payment_status,
                payment_method, payment_provider, payment_reference
            FROM menu_orders
            WHERE order_reference = :reference AND user_id = :user_id
            LIMIT 1
        ");
        $stmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
        $order = $stmt->fetch();
        if (!$order) {
            api_json(404, ['success' => false, 'message' => 'Food order not found.']);
        }
        if ($order['payment_status'] === 'verified') {
            api_json(200, ['success' => true, 'paid' => true]);
        }
        $provider = $order['payment_provider'] ?: 'paymongo';
        $mode = $provider === 'xendit'
            ? (getenv('XENDIT_MODE') ?: 'test')
            : (getenv('PAYMONGO_MODE') ?: 'test');
        if (!api_test_checkout_verification_available($provider)) {
            api_json(403, ['success' => false, 'message' => 'Direct checkout verification is available only for development test payments.']);
        }
        if ($order['payment_method'] === 'cash_on_delivery' ||
            $order['status'] !== 'pending_payment' ||
            $order['payment_status'] !== 'pending' ||
            !is_string($order['payment_reference']) || $order['payment_reference'] === '') {
            api_json(409, ['success' => false, 'message' => 'This order has no pending online checkout.']);
        }

        $paidPayment = $provider === 'xendit'
            ? api_xendit_paid_session($order['payment_reference'], $reference)
            : api_paymongo_paid_checkout($order['payment_reference'], $reference, $mode);
        if ($paidPayment === null) {
            api_json(200, ['success' => true, 'paid' => false]);
        }
        if ($provider === 'xendit') {
            $appliedPayment = api_apply_xendit_paid_session(
                $pdo,
                $reference,
                $order['payment_reference'],
                $paidPayment
            );
            api_json(200, [
                'success' => true,
                'paid' => true,
                'manual_review' => $appliedPayment['manual_review'],
            ]);
        }

        $pdo->beginTransaction();
        $lockStmt = $pdo->prepare("
            SELECT id, total_pesos, status, payment_status, payment_reference
            FROM menu_orders
            WHERE order_reference = :reference AND user_id = :user_id
            FOR UPDATE
        ");
        $lockStmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
        $lockedOrder = $lockStmt->fetch();
        if (!$lockedOrder || !hash_equals((string) $lockedOrder['payment_reference'], $order['payment_reference'])) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The checkout associated with this order has changed.']);
        }
        if ($lockedOrder['payment_status'] === 'verified') {
            $pdo->commit();
            api_json(200, ['success' => true, 'paid' => true]);
        }

        $amountMatches = $paidPayment['currency'] === 'PHP' &&
            $paidPayment['amount'] === (int) $lockedOrder['total_pesos'] * 100;
        if (!$amountMatches) {
            error_log('[PayMongo Checkout Verification] Food order amount or currency mismatch for ' . $reference . '.');
            $pdo->prepare("
                UPDATE menu_orders
                SET payment_status = 'failed',
                    payment_note = 'PayMongo payment amount or currency mismatch; manual review required'
                WHERE id = :id
            ")->execute([':id' => $lockedOrder['id']]);
            $pdo->commit();
            api_json(200, ['success' => true, 'paid' => true, 'manual_review' => true]);
        }

        $pdo->prepare("
            UPDATE menu_orders
            SET status = 'paid', payment_status = 'verified',
                payment_note = :payment_note, paid_at = UTC_TIMESTAMP()
            WHERE id = :id AND status = 'pending_payment'
        ")->execute([
            ':payment_note' => 'PayMongo payment ' . $paidPayment['payment_id'],
            ':id' => $lockedOrder['id'],
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'paid' => true]);
    }

    $stmt = $pdo->prepare("
        SELECT p.id AS payment_id, p.status AS payment_status,
            p.amount_pesos, p.external_reference, p.method, r.id AS reservation_id,
            r.status AS reservation_status, r.total_pesos, r.unit_id,
            r.check_in, r.check_out, r.hold_expires_at
        FROM payments AS p
        INNER JOIN reservations AS r ON r.id = p.reservation_id
        WHERE r.booking_reference = :reference
            AND r.user_id = :user_id
            AND p.entry_type = 'payment'
        ORDER BY p.id DESC
        LIMIT 1
    ");
    $stmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
    $record = $stmt->fetch();
    if (!$record) {
        api_json(404, ['success' => false, 'message' => 'Reservation checkout not found.']);
    }
    if ($record['payment_status'] === 'verified') {
        api_json(200, ['success' => true, 'paid' => true]);
    }
    $provider = str_ends_with((string) $record['method'], '_xendit') ? 'xendit' : 'paymongo';
    $mode = $provider === 'xendit'
        ? (getenv('XENDIT_MODE') ?: 'test')
        : (getenv('PAYMONGO_MODE') ?: 'test');
    if (!api_test_checkout_verification_available($provider)) {
        api_json(403, ['success' => false, 'message' => 'Direct checkout verification is available only for development test payments.']);
    }
    if ($record['payment_status'] !== 'pending' ||
        !is_string($record['external_reference']) || $record['external_reference'] === '') {
        api_json(409, ['success' => false, 'message' => 'This reservation has no pending online checkout session.']);
    }

    $paidPayment = $provider === 'xendit'
        ? api_xendit_paid_session($record['external_reference'], $reference)
        : api_paymongo_paid_checkout($record['external_reference'], $reference, $mode);
    if ($paidPayment === null) {
        api_json(200, ['success' => true, 'paid' => false]);
    }
    if ($provider === 'xendit') {
        $appliedPayment = api_apply_xendit_paid_session(
            $pdo,
            $reference,
            $record['external_reference'],
            $paidPayment
        );
        api_json(200, [
            'success' => true,
            'paid' => true,
            'manual_review' => $appliedPayment['manual_review'],
        ]);
    }

    $pdo->beginTransaction();
    $lockStmt = $pdo->prepare("
        SELECT p.id AS payment_id, p.status AS payment_status,
            p.amount_pesos, p.external_reference, r.id AS reservation_id,
            r.status AS reservation_status, r.total_pesos, r.unit_id,
            r.check_in, r.check_out, r.hold_expires_at
        FROM payments AS p
        INNER JOIN reservations AS r ON r.id = p.reservation_id
        WHERE r.booking_reference = :reference
            AND r.user_id = :user_id
            AND p.entry_type = 'payment'
        ORDER BY p.id DESC
        LIMIT 1
        FOR UPDATE
    ");
    $lockStmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
    $lockedRecord = $lockStmt->fetch();
    if (!$lockedRecord || !hash_equals((string) $lockedRecord['external_reference'], $record['external_reference'])) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'The checkout associated with this reservation has changed.']);
    }
    if ($lockedRecord['payment_status'] === 'verified') {
        $pdo->commit();
        api_json(200, ['success' => true, 'paid' => true]);
    }

    if ($paidPayment['currency'] !== 'PHP') {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'PayMongo returned an unexpected payment currency.']);
    }
    $amountMatches = $paidPayment['amount'] === (int) $lockedRecord['total_pesos'] * 100 &&
        (int) $lockedRecord['amount_pesos'] === (int) $lockedRecord['total_pesos'];
    $holdIsActive = $lockedRecord['reservation_status'] === 'pending_payment' &&
        $lockedRecord['hold_expires_at'] !== null &&
        strtotime($lockedRecord['hold_expires_at'] . ' UTC') > time();
    $canConfirm = $lockedRecord['reservation_status'] === 'confirmed';
    $statusBeforeConfirmation = $lockedRecord['reservation_status'];

    if (!$canConfirm && $amountMatches && $holdIsActive) {
        $canConfirm = true;
    } elseif (!$canConfirm && $amountMatches &&
        in_array($lockedRecord['reservation_status'], ['pending_payment', 'expired'], true) &&
        $lockedRecord['check_in'] > (new DateTimeImmutable('today', new DateTimeZone('Asia/Manila')))->format('Y-m-d')) {
        $unitLockStmt = $pdo->prepare("
            SELECT id FROM accommodation_units
            WHERE id = :id AND status = 'active'
            FOR UPDATE
        ");
        $unitLockStmt->execute([':id' => $lockedRecord['unit_id']]);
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
                ':block_unit' => $lockedRecord['unit_id'],
                ':block_check_out' => $lockedRecord['check_out'],
                ':block_check_in' => $lockedRecord['check_in'],
                ':reservation_unit' => $lockedRecord['unit_id'],
                ':reservation_id' => $lockedRecord['reservation_id'],
                ':reservation_check_out' => $lockedRecord['check_out'],
                ':reservation_check_in' => $lockedRecord['check_in'],
            ]);
            $canConfirm = !(bool) $conflictStmt->fetchColumn();
        }
    }

    $paymentNote = 'PayMongo payment ' . $paidPayment['payment_id'];
    if (!$amountMatches) {
        $paymentNote .= '; amount mismatch requires manual review';
        error_log('[PayMongo Checkout Verification] Reservation amount mismatch for ' . $reference . '.');
    } elseif (!$canConfirm) {
        $paymentNote .= '; payment received after hold and inventory requires manual review';
        error_log('[PayMongo Checkout Verification] Late payment requires inventory or refund review for ' . $reference . '.');
    }

    $pdo->prepare("
        UPDATE payments
        SET status = 'verified', verified_at = UTC_TIMESTAMP(), note = :note
        WHERE id = :id AND status = 'pending'
    ")->execute([
        ':note' => $paymentNote,
        ':id' => $lockedRecord['payment_id'],
    ]);
    if ($canConfirm && $lockedRecord['reservation_status'] !== 'confirmed') {
        $pdo->prepare("
            UPDATE reservations
            SET status = 'pending_confirmation', hold_expires_at = NULL
            WHERE id = :id AND status IN ('pending_payment','expired')
        ")->execute([':id' => $lockedRecord['reservation_id']]);
        $historyStmt = $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, :from_status, 'pending_confirmation', NULL,
                'PayMongo payment verified; awaiting admin confirmation')
        ");
        $historyStmt->execute([
            ':reservation_id' => $lockedRecord['reservation_id'],
            ':from_status' => $statusBeforeConfirmation,
        ]);
    }
    $pdo->commit();
    api_json(200, [
        'success' => true,
        'paid' => true,
        'manual_review' => !$canConfirm || !$amountMatches,
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('PayMongo Checkout Verification', $exception);
} catch (RuntimeException $exception) {
    error_log('[PayMongo Checkout Verification] ' . $exception->getMessage());
    api_json(502, ['success' => false, 'message' => $exception->getMessage()]);
}
