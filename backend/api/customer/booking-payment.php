<?php

require_once __DIR__ . '/../shared/system-settings.php';
require_once __DIR__ . '/../shared/xendit-payment-session.php';

api_require_method('POST');
$user = api_require_role('guest');

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (
    !is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)
) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
api_reject_unknown_fields($data, ['reference', 'payment_method']);
$reference = api_body_string($data, 'reference');
$paymentMethod = api_body_string($data, 'payment_method');
$provider = api_online_payment_provider();
$paymongoMethods = [
    'card' => 'card_paymongo',
    'gcash' => 'gcash_paymongo',
    'paymaya' => 'paymaya_paymongo',
    'grab_pay' => 'grabpay_paymongo',
    'shopeepay' => 'shopeepay_paymongo',
];
$xenditMethods = [
    'card' => 'card_xendit',
    'gcash' => 'gcash_xendit',
];
$demoMethods = [
    'card' => 'card_demo',
    'gcash' => 'gcash_demo',
];
$onlineMethods = $provider === 'xendit'
    ? $xenditMethods
    : ($provider === 'demo'
        ? $demoMethods
        : ($provider === 'paymongo' ? $paymongoMethods : []));
$paymentChannels = [
    'card_paymongo' => 'card',
    'gcash_paymongo' => 'gcash',
    'paymaya_paymongo' => 'paymaya',
    'grabpay_paymongo' => 'grab_pay',
    'shopeepay_paymongo' => 'shopeepay',
    'card_xendit' => 'card',
    'gcash_xendit' => 'gcash',
    'card_demo' => 'card',
    'gcash_demo' => 'gcash',
];
if ($paymentMethod !== 'cash_on_arrival' &&
    !in_array($paymentMethod, ['card', 'gcash', 'paymaya', 'grab_pay', 'shopeepay'], true)) {
    api_json(422, ['success' => false, 'message' => 'Choose a supported online payment method or pay at the property.']);
}

try {
    $pdo = api_database();
    $settings = api_load_system_settings($pdo);
    $pdo->beginTransaction();
    $reservationStmt = $pdo->prepare("
        SELECT id, booking_reference, room_name_snapshot, guest_first_name,
            guest_last_name, guest_email, total_pesos, status, hold_expires_at
        FROM reservations
        WHERE booking_reference = :reference AND user_id = :user_id
        FOR UPDATE
    ");
    $reservationStmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
    $reservation = $reservationStmt->fetch();
    if (!$reservation) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Reservation not found.']);
    }
    $paymentStmt = $pdo->prepare("
        SELECT id, external_reference, checkout_url, status, method
        FROM payments
        WHERE reservation_id = :reservation_id
            AND entry_type = 'payment'
        ORDER BY id DESC
        LIMIT 1
        FOR UPDATE
    ");
    $paymentStmt->execute([':reservation_id' => $reservation['id']]);
    $payment = $paymentStmt->fetch();
    $previousPaymentChannel = $payment
        ? ($paymentChannels[$payment['method']] ?? null)
        : null;
    $hasExistingCheckoutForMethod = $payment &&
        is_string($payment['checkout_url']) && $payment['checkout_url'] !== '' &&
        $previousPaymentChannel === $paymentMethod;
    if ($paymentMethod !== 'cash_on_arrival' && !isset($onlineMethods[$paymentMethod]) &&
        !$hasExistingCheckoutForMethod) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'This online payment method is not supported by the active payment provider.']);
    }
    $methodDisabled = ($paymentMethod === 'gcash' && !$settings['gcash_enabled']) ||
        ($paymentMethod === 'card' && !$settings['card_enabled']);
    $methodWasPreviouslySelected = $payment &&
        $previousPaymentChannel === $paymentMethod;
    if ($methodDisabled && !$methodWasPreviouslySelected) {
        $pdo->rollBack();
        api_json(409, [
            'success' => false,
            'message' => 'That payment method is currently unavailable for new checkouts. Choose another method and try again.',
        ]);
    }
    if ($paymentMethod === 'cash_on_arrival') {
        if (
            $reservation['status'] === 'pending_confirmation' && $payment &&
            $payment['method'] === 'cash_on_arrival' && $payment['status'] === 'pending'
        ) {
            $pdo->commit();
            api_json(200, [
                'success' => true,
                'awaiting_approval' => true,
                'payment_due_at_property' => true,
                'reference' => $reference,
            ]);
        }
        if (
            $reservation['status'] === 'confirmed' && $payment &&
            $payment['method'] === 'cash_on_arrival' && $payment['status'] === 'pending'
        ) {
            $pdo->commit();
            api_json(200, [
                'success' => true,
                'confirmed' => true,
                'payment_due_at_property' => true,
                'reference' => $reference,
            ]);
        }
        if (
            $reservation['status'] !== 'pending_payment' ||
            $reservation['hold_expires_at'] === null ||
            strtotime($reservation['hold_expires_at'] . ' UTC') <= time()
        ) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'This reservation hold has expired. Please start a new booking.']);
        }
        if ($payment && $payment['checkout_url'] !== null && $payment['checkout_url'] !== '') {
            $pdo->rollBack();
            api_json(409, [
                'success' => false,
                'message' => 'An online checkout has already started for this reservation. Finish or cancel that checkout before choosing pay at the property.',
            ]);
        }
        if ($payment) {
            $savePaymentStmt = $pdo->prepare("
                UPDATE payments
                SET method = 'cash_on_arrival', amount_pesos = :amount,
                    status = 'pending', external_reference = NULL,
                    checkout_url = NULL, note = 'Payment due at property'
                WHERE id = :id
            ");
            $savePaymentStmt->execute([
                ':amount' => $reservation['total_pesos'],
                ':id' => $payment['id'],
            ]);
        } else {
            $savePaymentStmt = $pdo->prepare("
                INSERT INTO payments (reservation_id, entry_type, method, amount_pesos, status, note)
                VALUES (:reservation_id, 'payment', 'cash_on_arrival', :amount, 'pending', 'Payment due at property')
            ");
            $savePaymentStmt->execute([
                ':reservation_id' => $reservation['id'],
                ':amount' => $reservation['total_pesos'],
            ]);
        }
        $pdo->prepare("
            UPDATE reservations
            SET status = 'pending_confirmation', hold_expires_at = NULL
            WHERE id = :id AND status = 'pending_payment'
        ")->execute([':id' => $reservation['id']]);
        $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, 'pending_payment', 'pending_confirmation', :user_id, 'Guest submitted booking request with payment due at property')
        ")->execute([
            ':reservation_id' => $reservation['id'],
            ':user_id' => $user['id'],
        ]);
        api_audit($pdo, $user['id'], 'reservation.payment_due_at_property', 'reservation', $reference, [
            'payment_method' => 'cash_on_arrival',
            'amount_due_pesos' => (int) $reservation['total_pesos'],
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'awaiting_approval' => true,
            'payment_due_at_property' => true,
            'reference' => $reference,
        ]);
    }

    if ($payment && $payment['status'] === 'verified') {
        $pdo->commit();
        api_json(200, ['success' => true, 'paid' => true, 'reference' => $reference]);
    }
    if (
        $reservation['status'] !== 'pending_payment' ||
        $reservation['hold_expires_at'] === null ||
        strtotime($reservation['hold_expires_at'] . ' UTC') <= time()
    ) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'This reservation hold has expired. Please start a new booking.']);
    }

    $storedMethod = $onlineMethods[$paymentMethod] ?? null;
    if ($payment && is_string($payment['checkout_url']) && $payment['checkout_url'] !== '') {
        $existingProvider = str_ends_with($payment['method'], '_xendit')
            ? 'xendit'
            : (str_ends_with($payment['method'], '_demo') ? 'demo' : 'paymongo');
        $existingChannel = $paymentChannels[$payment['method']] ?? null;
        if ($existingProvider === 'demo') {
            if ($existingChannel === $paymentMethod) {
                $pdo->commit();
                api_json(200, [
                    'success' => true,
                    'checkout_url' => $payment['checkout_url'],
                    'reference' => $reference,
                ]);
            }
            $pdo->rollBack();
            api_json(409, [
                'success' => false,
                'message' => 'A different online checkout is already active. Finish or cancel it before choosing another payment method.',
            ]);
        }
        if ($existingProvider === 'xendit') {
            try {
                $existingSession = api_xendit_retrieve_session(
                    (string) $payment['external_reference'],
                    $reference
                );
            } catch (RuntimeException $exception) {
                $pdo->rollBack();
                error_log('[Customer Booking Payment API] ' . $exception->getMessage());
                api_json(502, ['success' => false, 'message' => 'Xendit could not verify the existing checkout. Please try again.']);
            }
            if ($existingSession['status'] === 'COMPLETED') {
                if (!is_string($existingSession['payment_id'])) {
                    $pdo->rollBack();
                    api_json(502, ['success' => false, 'message' => 'Xendit returned incomplete payment details.']);
                }
                $pdo->commit();
                $appliedPayment = api_apply_xendit_paid_session($pdo, $reference, (string) $payment['external_reference'], [
                    'payment_id' => $existingSession['payment_id'],
                    'amount_pesos' => $existingSession['amount_pesos'],
                    'currency' => $existingSession['currency'],
                ]);
                api_json(200, [
                    'success' => true,
                    'paid' => true,
                    'manual_review' => $appliedPayment['manual_review'],
                    'reference' => $reference,
                ]);
            }
            if (in_array($existingSession['status'], ['EXPIRED', 'CANCELED', 'CANCELLED'], true)) {
                $pdo->prepare("
                    UPDATE payments
                    SET external_reference = NULL, checkout_url = NULL,
                        note = 'Previous Xendit payment session expired'
                    WHERE id = :id AND status = 'pending'
                ")->execute([':id' => $payment['id']]);
                $payment['external_reference'] = null;
                $payment['checkout_url'] = null;
            } elseif ($existingSession['status'] === 'ACTIVE' && $existingChannel === $paymentMethod) {
                $pdo->commit();
                api_json(200, [
                    'success' => true,
                    'checkout_url' => $payment['checkout_url'],
                    'reference' => $reference,
                ]);
            } elseif ($existingSession['status'] !== 'ACTIVE') {
                $pdo->rollBack();
                api_json(502, ['success' => false, 'message' => 'Xendit returned an unexpected checkout status.']);
            } elseif ($existingChannel !== $paymentMethod) {
                $pdo->rollBack();
                api_json(409, [
                    'success' => false,
                    'message' => 'A different online checkout is already active. Finish or cancel it before choosing another payment method.',
                ]);
            }
        } elseif ($existingChannel === $paymentMethod) {
            $pdo->commit();
            api_json(200, [
                'success' => true,
                'checkout_url' => $payment['checkout_url'],
                'reference' => $reference,
            ]);
        } else {
            $pdo->rollBack();
            api_json(409, [
                'success' => false,
                'message' => 'A different online checkout is already active. Finish or cancel it before choosing another payment method.',
            ]);
        }
    }

    if (!is_string($storedMethod)) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'This online payment method is not supported by the active payment provider.']);
    }
    if (!api_online_payment_provider_is_configured($provider)) {
        $pdo->rollBack();
        error_log('[Customer Booking Payment API] ' . ($provider ?? 'unknown') . ' or public HTTPS URL configuration is missing.');
        api_json(503, [
            'success' => false,
            'message' => 'Online payment is not configured yet. Choose pay at the property or contact the resort.',
        ]);
    }
    if ($provider !== 'demo' && !function_exists('curl_init')) {
        $pdo->rollBack();
        error_log('[Customer Booking Payment API] PHP cURL extension is not enabled.');
        api_json(500, ['success' => false, 'message' => 'The online payment service is unavailable.']);
    }

    $amountPesos = (int) $reservation['total_pesos'];
    if ($amountPesos < 1 || $amountPesos > intdiv(PHP_INT_MAX, 100)) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'The reservation amount cannot be sent to the payment provider.']);
    }
    $baseUrl = rtrim((string) getenv('BOOKING_PUBLIC_BASE_URL'), '/');
    $successUrl = $baseUrl . '/pages/public/booking/step-5-confirmation.html?reference=' .
        rawurlencode($reference);
    $cancelUrl = $baseUrl . '/pages/public/booking/step-4-summary.html?reference=' .
        rawurlencode($reference) . '&payment=cancelled';
    if ($provider === 'demo') {
        $checkoutSessionId = 'demo_' . bin2hex(random_bytes(16));
        $checkoutUrl = $baseUrl . '/pages/public/payment/demo-checkout.html?reference=' .
            rawurlencode($reference);
    } elseif ($provider === 'xendit') {
        try {
            $session = api_xendit_create_payment_session(
                $reference,
                $amountPesos,
                $paymentMethod,
                $reservation['room_name_snapshot'] . ' reservation',
                $successUrl,
                $cancelUrl,
                [
                    'booking_reference' => $reference,
                    'user_id' => (string) $user['id'],
                ]
            );
        } catch (RuntimeException $exception) {
            $pdo->rollBack();
            error_log('[Customer Booking Payment API] ' . $exception->getMessage());
            api_json(502, [
                'success' => false,
                'message' => $exception->getMessage() . ' Your reservation is still held; please try again.',
            ]);
        }
        $checkoutSessionId = $session['session_id'];
        $checkoutUrl = $session['checkout_url'];
    } else {
        $secretKey = getenv('PAYMONGO_SECRET_KEY');
        $amountCentavos = $amountPesos * 100;
        $checkoutPayload = [
            'data' => [
                'attributes' => [
                    'line_items' => [[
                        'name' => $reservation['room_name_snapshot'] . ' reservation',
                        'amount' => $amountCentavos,
                        'currency' => 'PHP',
                        'quantity' => 1,
                    ]],
                    'payment_method_types' => [$paymentMethod],
                    'billing' => [
                        'name' => $reservation['guest_first_name'] . ' ' . $reservation['guest_last_name'],
                        'email' => $reservation['guest_email'],
                    ],
                    'success_url' => $successUrl,
                    'cancel_url' => $cancelUrl,
                    'reference_number' => $reference,
                    'send_email_receipt' => true,
                    'metadata' => [
                        'booking_reference' => $reference,
                        'user_id' => (string) $user['id'],
                    ],
                ],
            ],
        ];

        $curl = curl_init('https://api.paymongo.com/v2/checkout_sessions');
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($checkoutPayload, JSON_UNESCAPED_SLASHES),
            CURLOPT_HTTPHEADER => [
                'Authorization: Basic ' . base64_encode($secretKey . ':'),
                'Content-Type: application/json',
                'Accept: application/json',
            ],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => 25,
        ]);
        $providerBody = curl_exec($curl);
        $providerStatus = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
        $curlError = curl_error($curl);
        curl_close($curl);

        if (!is_string($providerBody) || $providerStatus < 200 || $providerStatus >= 300) {
            $pdo->rollBack();
            error_log('[Customer Booking Payment API] PayMongo checkout request failed: HTTP ' .
                $providerStatus . ($curlError !== '' ? ' (' . $curlError . ')' : ''));
            $authenticationRejected = in_array($providerStatus, [401, 403], true);
            api_json($authenticationRejected ? 503 : 502, [
                'success' => false,
                'message' => $authenticationRejected
                    ? 'Online payment is temporarily unavailable. No payment was made. Your reservation is still held; contact the resort before trying again.'
                    : 'Could not start ' . ($paymentMethod === 'paymaya' ? 'Maya' : $paymentMethod) .
                        ' checkout. Your reservation is still held; please try again.',
            ]);
        }

        $providerResult = json_decode($providerBody, true);
        $checkoutSessionId = $providerResult['data']['id'] ?? null;
        $checkoutUrl = $providerResult['data']['attributes']['checkout_url'] ?? null;
        if (
            !is_string($checkoutSessionId) || !is_string($checkoutUrl) ||
            filter_var($checkoutUrl, FILTER_VALIDATE_URL) === false ||
            parse_url($checkoutUrl, PHP_URL_HOST) !== 'checkout.paymongo.com'
        ) {
            $pdo->rollBack();
            error_log('[Customer Booking Payment API] PayMongo returned an invalid checkout response.');
            api_json(502, ['success' => false, 'message' => 'The payment provider returned an invalid checkout session.']);
        }
    }

    if ($payment) {
        $savePaymentStmt = $pdo->prepare("
            UPDATE payments
            SET method = :method, amount_pesos = :amount,
                status = 'pending', external_reference = :external_reference,
                checkout_url = :checkout_url, note = NULL
            WHERE id = :id
        ");
        $savePaymentStmt->execute([
            ':method' => $storedMethod,
            ':amount' => $reservation['total_pesos'],
            ':external_reference' => $checkoutSessionId,
            ':checkout_url' => $checkoutUrl,
            ':id' => $payment['id'],
        ]);
    } else {
        $savePaymentStmt = $pdo->prepare("
            INSERT INTO payments (
                reservation_id, entry_type, method, amount_pesos,
                status, external_reference, checkout_url
            ) VALUES (
                :reservation_id, 'payment', :method, :amount,
                'pending', :external_reference, :checkout_url
            )
        ");
        $savePaymentStmt->execute([
            ':method' => $storedMethod,
            ':reservation_id' => $reservation['id'],
            ':amount' => $reservation['total_pesos'],
            ':external_reference' => $checkoutSessionId,
            ':checkout_url' => $checkoutUrl,
        ]);
    }

    $pdo->commit();
    api_json(200, [
        'success' => true,
        'checkout_url' => $checkoutUrl,
        'reference' => $reference,
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Customer Booking Payment API', $exception);
} catch (RuntimeException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[Customer Booking Payment API] ' . $exception->getMessage());
    api_json(502, ['success' => false, 'message' => 'Xendit could not verify this checkout. Please try again.']);
}
