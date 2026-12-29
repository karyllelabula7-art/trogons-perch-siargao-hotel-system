<?php

require_once __DIR__ . '/http.php';

function api_xendit_create_payment_session(
    string $reference,
    int $amountPesos,
    string $paymentMethod,
    string $description,
    string $successUrl,
    string $cancelUrl,
    array $metadata = []
): array {
    if (!api_xendit_checkout_is_configured() || !function_exists('curl_init')) {
        throw new RuntimeException('Xendit checkout is not configured correctly.');
    }
    if ($amountPesos < 1 || !in_array($paymentMethod, ['card', 'gcash'], true) ||
        ($paymentMethod === 'card' && $amountPesos < 20)) {
        throw new RuntimeException('The Xendit payment details are invalid.');
    }
    foreach ([$successUrl, $cancelUrl] as $returnUrl) {
        if (filter_var($returnUrl, FILTER_VALIDATE_URL) === false ||
            strtolower((string) parse_url($returnUrl, PHP_URL_SCHEME)) !== 'https') {
            throw new RuntimeException('Xendit requires HTTPS return URLs. Configure the public site URL to use an HTTPS tunnel or deployed domain.');
        }
    }

    $secretKey = getenv('XENDIT_SECRET_KEY');
    $channel = $paymentMethod === 'card' ? 'CARDS' : 'GCASH';
    $payload = [
        'reference_id' => $reference,
        'session_type' => 'PAY',
        'mode' => 'PAYMENT_LINK',
        'amount' => $amountPesos,
        'currency' => 'PHP',
        'country' => 'PH',
        'allowed_payment_channels' => [$channel],
        'description' => mb_substr($description, 0, 100),
        'success_return_url' => $successUrl,
        'cancel_return_url' => $cancelUrl,
        'metadata' => $metadata,
    ];

    $curl = curl_init('https://api.xendit.co/sessions');
    if ($curl === false) {
        throw new RuntimeException('Could not initialize Xendit checkout.');
    }
    try {
        $encodedPayload = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    } catch (JsonException $exception) {
        curl_close($curl);
        throw new RuntimeException('The Xendit checkout details could not be encoded.', 0, $exception);
    }
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $encodedPayload,
        CURLOPT_HTTPAUTH => CURLAUTH_BASIC,
        CURLOPT_USERPWD => $secretKey . ':',
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'Accept: application/json',
        ],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 25,
    ]);
    $response = curl_exec($curl);
    $curlError = curl_error($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);

    if (!is_string($response) || $status < 200 || $status >= 300) {
        error_log('[Xendit Payment Session] Create request failed with HTTP ' . $status .
            ($curlError !== '' ? ': ' . $curlError : '.'));
        throw new RuntimeException(in_array($status, [401, 403], true)
            ? 'Xendit rejected the server credentials or payment permissions. No payment was made.'
            : 'Xendit could not start this checkout. No payment was made.');
    }

    $result = json_decode($response, true);
    $sessionId = is_array($result)
        ? ($result['payment_session_id'] ?? $result['id'] ?? null)
        : null;
    $checkoutUrl = is_array($result) ? ($result['payment_link_url'] ?? null) : null;
    $responseReference = is_array($result) ? ($result['reference_id'] ?? null) : null;
    $responseAmount = is_array($result) ? ($result['amount'] ?? null) : null;
    $responseCurrency = is_array($result) ? ($result['currency'] ?? null) : null;
    $responseStatus = is_array($result) ? ($result['status'] ?? null) : null;
    $checkoutHost = is_string($checkoutUrl)
        ? strtolower((string) parse_url($checkoutUrl, PHP_URL_HOST))
        : '';
    $allowedCheckoutHost = in_array($checkoutHost, [
        'checkout.xendit.co',
        'checkout-staging.xendit.co',
        'xen.to',
        'dev.xen.to',
    ], true);

    if (!is_string($sessionId) || !preg_match('/^[A-Za-z0-9_-]{8,160}$/', $sessionId) ||
        !is_string($checkoutUrl) || filter_var($checkoutUrl, FILTER_VALIDATE_URL) === false ||
        strtolower((string) parse_url($checkoutUrl, PHP_URL_SCHEME)) !== 'https' ||
        !$allowedCheckoutHost || $responseReference !== $reference ||
        !is_int($responseAmount) || $responseAmount !== $amountPesos ||
        $responseCurrency !== 'PHP' || $responseStatus !== 'ACTIVE') {
        error_log('[Xendit Payment Session] Provider returned an incomplete or mismatched session.');
        throw new RuntimeException('Xendit returned an invalid checkout session.');
    }

    return [
        'session_id' => $sessionId,
        'checkout_url' => $checkoutUrl,
    ];
}

function api_xendit_retrieve_session(string $sessionId, string $reference): array
{
    $secretKey = getenv('XENDIT_SECRET_KEY');
    if (!is_string($secretKey) || $secretKey === '' ||
        !preg_match('/^[A-Za-z0-9_-]{8,160}$/', $sessionId)) {
        throw new RuntimeException('Xendit checkout verification is not configured correctly.');
    }

    $curl = curl_init('https://api.xendit.co/sessions/' . rawurlencode($sessionId));
    if ($curl === false) {
        throw new RuntimeException('Could not initialize Xendit checkout verification.');
    }
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPAUTH => CURLAUTH_BASIC,
        CURLOPT_USERPWD => $secretKey . ':',
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 20,
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
    ]);
    $response = curl_exec($curl);
    $curlError = curl_error($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);

    if (!is_string($response) || $status < 200 || $status >= 300) {
        error_log('[Xendit Payment Session] Verification request failed with HTTP ' . $status .
            ($curlError !== '' ? ': ' . $curlError : '.'));
        throw new RuntimeException('Xendit could not verify this checkout yet.');
    }

    $payload = json_decode($response, true);
    $session = is_array($payload) && is_array($payload['data'] ?? null)
        ? $payload['data']
        : $payload;
    $responseId = is_array($session)
        ? ($session['payment_session_id'] ?? $session['id'] ?? null)
        : null;
    if (!is_array($session) || $responseId !== $sessionId ||
        ($session['reference_id'] ?? null) !== $reference ||
        ($session['currency'] ?? null) !== 'PHP' ||
        !is_int($session['amount'] ?? null)) {
        error_log('[Xendit Payment Session] Provider returned an incomplete or mismatched session.');
        throw new RuntimeException('Xendit returned an invalid checkout response.');
    }

    if (!is_string($session['status'] ?? null) || $session['status'] === '') {
        error_log('[Xendit Payment Session] Retrieved session did not contain a status.');
        throw new RuntimeException('Xendit returned incomplete session details.');
    }

    return [
        'session_id' => $sessionId,
        'reference' => $reference,
        'status' => $session['status'],
        'payment_id' => $session['payment_id'] ?? null,
        'amount_pesos' => $session['amount'],
        'currency' => $session['currency'],
    ];
}

function api_xendit_paid_session(string $sessionId, string $reference): ?array
{
    $session = api_xendit_retrieve_session($sessionId, $reference);
    if ($session['status'] !== 'COMPLETED') {
        return null;
    }
    if (!is_string($session['payment_id']) || $session['payment_id'] === '') {
        error_log('[Xendit Payment Session] Completed session did not contain a payment ID.');
        throw new RuntimeException('Xendit returned incomplete payment details.');
    }

    return [
        'payment_id' => $session['payment_id'],
        'amount_pesos' => $session['amount_pesos'],
        'currency' => $session['currency'],
    ];
}

function api_apply_xendit_paid_session(PDO $pdo, string $reference, string $sessionId, array $paidPayment): array
{
    $pdo->beginTransaction();
    if (str_starts_with($reference, 'TP-MO-')) {
        $stmt = $pdo->prepare("
            SELECT id, total_pesos, status, payment_status, payment_reference
            FROM menu_orders
            WHERE order_reference = :reference AND payment_provider = 'xendit'
            FOR UPDATE
        ");
        $stmt->execute([':reference' => $reference]);
        $order = $stmt->fetch();
        if (!$order || !is_string($order['payment_reference']) ||
            !hash_equals($order['payment_reference'], $sessionId)) {
            $pdo->rollBack();
            throw new RuntimeException('The Xendit checkout associated with this order could not be found.');
        }
        if ($order['payment_status'] === 'verified') {
            $pdo->commit();
            return ['paid' => true, 'manual_review' => false];
        }

        $amountMatches = $paidPayment['currency'] === 'PHP' &&
            $paidPayment['amount_pesos'] === (int) $order['total_pesos'];
        if (!$amountMatches) {
            error_log('[Xendit Payment Session] Food order amount or currency mismatch for ' . $reference . '.');
            $pdo->prepare("
                UPDATE menu_orders
                SET payment_status = 'failed',
                    payment_note = 'Xendit payment amount or currency mismatch; manual review required'
                WHERE id = :id
            ")->execute([':id' => $order['id']]);
            $pdo->commit();
            return ['paid' => true, 'manual_review' => true];
        }

        $pdo->prepare("
            UPDATE menu_orders
            SET status = 'paid', payment_status = 'verified',
                payment_note = :payment_note, paid_at = UTC_TIMESTAMP()
            WHERE id = :id AND status = 'pending_payment'
        ")->execute([
            ':payment_note' => 'Xendit payment ' . $paidPayment['payment_id'],
            ':id' => $order['id'],
        ]);
        $pdo->commit();
        return ['paid' => true, 'manual_review' => false];
    }

    $stmt = $pdo->prepare("
        SELECT p.id AS payment_id, p.status AS payment_status,
            p.amount_pesos, p.external_reference, p.method,
            r.id AS reservation_id, r.status AS reservation_status,
            r.total_pesos, r.unit_id, r.check_in, r.check_out, r.hold_expires_at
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
    $record = $stmt->fetch();
    if (!$record || !is_string($record['external_reference']) ||
        !hash_equals($record['external_reference'], $sessionId)) {
        $pdo->rollBack();
        throw new RuntimeException('The Xendit checkout associated with this reservation could not be found.');
    }
    if ($record['payment_status'] === 'verified') {
        $pdo->commit();
        return ['paid' => true, 'manual_review' => false];
    }

    $amountMatches = $paidPayment['currency'] === 'PHP' &&
        $paidPayment['amount_pesos'] === (int) $record['total_pesos'] &&
        (int) $record['amount_pesos'] === (int) $record['total_pesos'];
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
        $unitStmt = $pdo->prepare("
            SELECT id FROM accommodation_units
            WHERE id = :id AND status = 'active'
            FOR UPDATE
        ");
        $unitStmt->execute([':id' => $record['unit_id']]);
        if ($unitStmt->fetchColumn()) {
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
    }

    $paymentNote = 'Xendit payment ' . $paidPayment['payment_id'];
    if (!$amountMatches) {
        $paymentNote .= '; amount mismatch requires manual review';
        error_log('[Xendit Payment Session] Reservation amount mismatch for ' . $reference . '.');
    } elseif (!$canConfirm) {
        $paymentNote .= '; payment received after hold and inventory requires manual review';
        error_log('[Xendit Payment Session] Late payment requires inventory or refund review for ' . $reference . '.');
    }
    $pdo->prepare("
        UPDATE payments
        SET status = 'verified', verified_at = UTC_TIMESTAMP(), note = :note
        WHERE id = :id AND status = 'pending'
    ")->execute([
        ':note' => $paymentNote,
        ':id' => $record['payment_id'],
    ]);
    if ($canConfirm && $record['reservation_status'] !== 'confirmed') {
        $pdo->prepare("
            UPDATE reservations
            SET status = 'pending_confirmation', hold_expires_at = NULL
            WHERE id = :id AND status IN ('pending_payment','expired')
        ")->execute([':id' => $record['reservation_id']]);
        $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, :from_status, 'pending_confirmation', NULL,
                'Xendit payment verified; awaiting admin confirmation')
        ")->execute([
            ':reservation_id' => $record['reservation_id'],
            ':from_status' => $statusBeforeConfirmation,
        ]);
    }
    $pdo->commit();
    return ['paid' => true, 'manual_review' => !$canConfirm || !$amountMatches];
}
