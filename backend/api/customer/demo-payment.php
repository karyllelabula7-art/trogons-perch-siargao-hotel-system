<?php

require_once __DIR__ . '/../shared/http.php';

function api_demo_payment_record(PDO $pdo, int $userId, string $reference, bool $forUpdate = false): ?array
{
    $lockClause = $forUpdate ? ' FOR UPDATE' : '';
    if (str_starts_with($reference, 'TP-MO-')) {
        $stmt = $pdo->prepare("
            SELECT id, order_reference AS reference,
                payment_method AS method, payment_provider AS provider,
                payment_reference AS session_reference, checkout_url,
                total_pesos, total_pesos AS amount_pesos,
                status AS item_status, payment_status, NULL AS hold_expires_at
            FROM menu_orders
            WHERE order_reference = :reference AND user_id = :user_id
            LIMIT 1" . $lockClause
        );
        $stmt->execute([':reference' => $reference, ':user_id' => $userId]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        $row['type'] = 'food_order';
        $row['channel'] = $row['method'];
        $row['amount_pesos'] = (int) $row['amount_pesos'];
        $row['total_pesos'] = (int) $row['total_pesos'];
        return $row;
    }

    $stmt = $pdo->prepare("
        SELECT p.id, r.booking_reference AS reference,
            p.method, 'demo' AS provider,
            p.external_reference AS session_reference, p.checkout_url,
            r.total_pesos, p.amount_pesos,
            r.status AS item_status, p.status AS payment_status,
            r.hold_expires_at
        FROM payments AS p
        INNER JOIN reservations AS r ON r.id = p.reservation_id
        WHERE r.booking_reference = :reference
            AND r.user_id = :user_id
            AND p.entry_type = 'payment'
        ORDER BY p.id DESC
        LIMIT 1" . $lockClause
    );
    $stmt->execute([':reference' => $reference, ':user_id' => $userId]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }

    $row['type'] = 'reservation';
    $row['channel'] = str_ends_with((string) $row['method'], '_demo')
        ? substr((string) $row['method'], 0, -5)
        : '';
    $row['amount_pesos'] = (int) $row['amount_pesos'];
    $row['total_pesos'] = (int) $row['total_pesos'];
    return $row;
}

function api_demo_payment_checkout_is_valid(array $record, string $reference): bool
{
    if ($record['provider'] !== 'demo' ||
        !in_array($record['channel'], ['gcash', 'card'], true) ||
        !is_string($record['session_reference']) ||
        !str_starts_with($record['session_reference'], 'demo_') ||
        !is_string($record['checkout_url']) ||
        $record['checkout_url'] === '') {
        return false;
    }

    $path = (string) parse_url($record['checkout_url'], PHP_URL_PATH);
    $query = [];
    parse_str((string) parse_url($record['checkout_url'], PHP_URL_QUERY), $query);

    return str_ends_with($path, '/pages/public/payment/demo-checkout.html') &&
        isset($query['reference']) &&
        is_string($query['reference']) &&
        hash_equals($reference, $query['reference']);
}

function api_demo_payment_is_pending(array $record): bool
{
    if ($record['payment_status'] === 'verified') {
        return true;
    }
    if ($record['payment_status'] !== 'pending' || $record['item_status'] !== 'pending_payment') {
        return false;
    }

    return $record['type'] !== 'reservation' ||
        (is_string($record['hold_expires_at']) &&
            strtotime($record['hold_expires_at'] . ' UTC') > time());
}

function api_demo_payment_urls(string $type, string $reference): array
{
    $baseUrl = rtrim((string) getenv('BOOKING_PUBLIC_BASE_URL'), '/');
    $encodedReference = rawurlencode($reference);
    if ($type === 'food_order') {
        return [
            'confirmation_url' => $baseUrl . '/pages/public/menu/order-confirmation.html?reference=' .
                $encodedReference,
            'cancel_url' => $baseUrl . '/pages/public/menu/menu.html?payment=cancelled&reference=' .
                $encodedReference,
        ];
    }

    return [
        'confirmation_url' => $baseUrl . '/pages/public/booking/step-5-confirmation.html?reference=' .
            $encodedReference,
        'cancel_url' => $baseUrl . '/pages/public/booking/step-4-summary.html?reference=' .
            $encodedReference . '&payment=cancelled',
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}
if (!api_demo_payment_is_enabled()) {
    api_json(404, ['success' => false, 'message' => 'The presentation payment simulator is not enabled.']);
}

$user = api_require_role('guest');
if ($method === 'POST') {
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    $requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($sessionToken) || $sessionToken === '' ||
        !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
        api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
    }

    $data = api_request_data();
    api_reject_unknown_fields($data, ['reference', 'action']);
    api_require_fields($data, ['reference', 'action']);
    $reference = api_body_string($data, 'reference');
    $action = api_body_string($data, 'action');
} else {
    $reference = api_query_string('reference');
    $action = '';
}

if ($reference === '' || strlen($reference) > 32 ||
    !preg_match('/^[A-Za-z0-9-]+$/', $reference)) {
    api_json(422, ['success' => false, 'message' => 'A valid payment reference is required.']);
}
if ($method === 'POST' && !in_array($action, ['success', 'declined', 'cancel'], true)) {
    api_json(422, ['success' => false, 'message' => 'Choose a supported demo payment outcome.']);
}

try {
    $pdo = api_database();
    $record = api_demo_payment_record($pdo, (int) $user['id'], $reference);
    if (!$record) {
        api_json(404, ['success' => false, 'message' => 'Demo checkout not found.']);
    }
    if (!api_demo_payment_checkout_is_valid($record, $reference)) {
        api_json(409, ['success' => false, 'message' => 'This checkout is not a presentation demo payment.']);
    }
    if (!api_demo_payment_is_pending($record)) {
        api_json(409, ['success' => false, 'message' => 'This demo checkout is no longer available.']);
    }

    $urls = api_demo_payment_urls($record['type'], $reference);
    if ($method === 'GET') {
        api_json(200, [
            'success' => true,
            'payment' => [
                'reference' => $reference,
                'type' => $record['type'],
                'channel' => $record['channel'],
                'amount_pesos' => $record['total_pesos'],
                'paid' => $record['payment_status'] === 'verified',
            ],
            'confirmation_url' => $urls['confirmation_url'],
            'cancel_url' => $urls['cancel_url'],
        ]);
    }

    if ($record['payment_status'] === 'verified') {
        api_json(200, [
            'success' => true,
            'paid' => true,
            'confirmation_url' => $urls['confirmation_url'],
        ]);
    }
    if ($action === 'cancel') {
        api_json(200, ['success' => true, 'paid' => false, 'cancel_url' => $urls['cancel_url']]);
    }
    if ($action === 'declined') {
        api_json(200, [
            'success' => true,
            'paid' => false,
            'outcome' => 'declined',
            'message' => 'Simulated decline only. No payment was made.',
        ]);
    }

    $pdo->beginTransaction();
    $lockedRecord = api_demo_payment_record($pdo, (int) $user['id'], $reference, true);
    if (!$lockedRecord ||
        !api_demo_payment_checkout_is_valid($lockedRecord, $reference) ||
        !api_demo_payment_is_pending($lockedRecord)) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'This demo checkout changed or expired.']);
    }
    if ($lockedRecord['payment_status'] === 'verified') {
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'paid' => true,
            'confirmation_url' => $urls['confirmation_url'],
        ]);
    }
    if ($lockedRecord['amount_pesos'] < 1 ||
        $lockedRecord['amount_pesos'] !== $lockedRecord['total_pesos']) {
        $pdo->rollBack();
        error_log('[Demo Payment API] Amount mismatch for ' . $reference . '.');
        api_json(409, ['success' => false, 'message' => 'The demo payment amount could not be verified.']);
    }

    $channelLabel = $lockedRecord['channel'] === 'gcash' ? 'GCash' : 'debit/credit card';
    $paymentNote = 'DEMO ONLY: simulated ' . $channelLabel . ' payment; no real funds transferred';
    if ($lockedRecord['type'] === 'food_order') {
        $updateStmt = $pdo->prepare("
            UPDATE menu_orders
            SET status = 'paid', payment_status = 'verified',
                payment_note = :payment_note, paid_at = UTC_TIMESTAMP()
            WHERE id = :id
                AND status = 'pending_payment'
                AND payment_status = 'pending'
                AND payment_provider = 'demo'
        ");
        $updateStmt->execute([
            ':payment_note' => $paymentNote,
            ':id' => $lockedRecord['id'],
        ]);
        if ($updateStmt->rowCount() !== 1) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The food order changed before the demo payment was recorded.']);
        }
        api_audit($pdo, $user['id'], 'menu_order.demo_payment_simulated', 'menu_order', (string) $lockedRecord['id'], [
            'order_reference' => $reference,
            'payment_method' => $lockedRecord['channel'],
            'amount_pesos' => $lockedRecord['total_pesos'],
            'real_funds_transferred' => false,
        ]);
    } else {
        $updatePayment = $pdo->prepare("
            UPDATE payments
            SET status = 'verified', verified_at = UTC_TIMESTAMP(), note = :note
            WHERE id = :id AND entry_type = 'payment' AND status = 'pending'
        ");
        $updatePayment->execute([
            ':note' => $paymentNote,
            ':id' => $lockedRecord['id'],
        ]);
        if ($updatePayment->rowCount() !== 1) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The reservation payment changed before the demo payment was recorded.']);
        }

        $updateReservation = $pdo->prepare("
            UPDATE reservations
            SET status = 'pending_confirmation', hold_expires_at = NULL
            WHERE id = (
                SELECT reservation_id FROM payments WHERE id = :payment_id
            ) AND status = 'pending_payment'
        ");
        $updateReservation->execute([':payment_id' => $lockedRecord['id']]);
        if ($updateReservation->rowCount() !== 1) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The reservation hold changed before the demo payment was recorded.']);
        }
        $historyStmt = $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            SELECT reservation_id, 'pending_payment', 'pending_confirmation', :user_id, :reason
            FROM payments
            WHERE id = :payment_id
        ");
        $historyStmt->execute([
            ':user_id' => $user['id'],
            ':reason' => $paymentNote,
            ':payment_id' => $lockedRecord['id'],
        ]);
        api_audit($pdo, $user['id'], 'reservation.demo_payment_simulated', 'reservation', $reference, [
            'payment_method' => $lockedRecord['channel'],
            'amount_pesos' => $lockedRecord['total_pesos'],
            'real_funds_transferred' => false,
        ]);
    }

    $pdo->commit();
    api_json(200, [
        'success' => true,
        'paid' => true,
        'demo' => true,
        'confirmation_url' => $urls['confirmation_url'],
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Customer Demo Payment API', $exception);
}
