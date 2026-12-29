<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/xendit-payment-session.php';

api_require_method('POST');
$user = api_require_role('guest');

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
api_reject_unknown_fields($data, ['reference']);
$reference = api_body_string($data, 'reference');
$baseUrl = rtrim((string) getenv('BOOKING_PUBLIC_BASE_URL'), '/');

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $orderStmt = $pdo->prepare("
        SELECT o.id, o.order_reference, o.total_pesos, o.status, o.payment_status,
            o.payment_method, o.payment_provider, o.payment_reference, o.checkout_url,
            u.first_name, u.last_name, u.email
        FROM menu_orders AS o
        INNER JOIN users AS u ON u.id = o.user_id
        WHERE o.order_reference = :reference AND o.user_id = :user_id
        FOR UPDATE
    ");
    $orderStmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
    $order = $orderStmt->fetch();
    if (!$order) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Food order not found.']);
    }
    if ($order['payment_status'] === 'verified') {
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'paid' => true,
            'reference' => $reference,
            'confirmation_url' => $baseUrl . '/pages/public/menu/order-confirmation.html?reference=' . rawurlencode($reference),
        ]);
    }
    if ($order['status'] !== 'pending_payment') {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'This food order is no longer payable.']);
    }
    if (!in_array($order['payment_method'], ['gcash', 'card'], true)) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'This food order uses cash on delivery and has no online checkout.']);
    }
    $provider = $order['payment_provider'] ?: 'paymongo';
    if (!api_online_payment_provider_is_configured($provider)) {
        $pdo->rollBack();
        error_log('[Customer Menu Order Payment API] ' . $provider . ' checkout configuration is missing.');
        api_json(503, [
            'success' => false,
            'message' => 'Online payment is not configured yet. Please contact the resort before submitting your food order.',
        ]);
    }
    if ($provider !== 'demo' && !function_exists('curl_init')) {
        error_log('[Customer Menu Order Payment API] PHP cURL extension is not enabled.');
        api_json(500, ['success' => false, 'message' => 'The online payment service is unavailable.']);
    }
    if ($order['checkout_url'] !== null && $order['checkout_url'] !== '') {
        if ($provider === 'xendit') {
            try {
                $session = api_xendit_retrieve_session((string) $order['payment_reference'], $reference);
            } catch (RuntimeException $exception) {
                $pdo->rollBack();
                error_log('[Customer Menu Order Payment API] ' . $exception->getMessage());
                api_json(502, ['success' => false, 'message' => 'Xendit could not verify the existing checkout. Please try again.']);
            }
            if ($session['status'] === 'COMPLETED') {
                if (!is_string($session['payment_id'])) {
                    $pdo->rollBack();
                    api_json(502, ['success' => false, 'message' => 'Xendit returned incomplete payment details.']);
                }
                $pdo->commit();
                $appliedPayment = api_apply_xendit_paid_session($pdo, $reference, (string) $order['payment_reference'], [
                    'payment_id' => $session['payment_id'],
                    'amount_pesos' => $session['amount_pesos'],
                    'currency' => $session['currency'],
                ]);
                api_json(200, [
                    'success' => true,
                    'paid' => true,
                    'manual_review' => $appliedPayment['manual_review'],
                    'reference' => $reference,
                    'confirmation_url' => $baseUrl . '/pages/public/menu/order-confirmation.html?reference=' .
                        rawurlencode($reference),
                ]);
            }
            if ($session['status'] === 'ACTIVE') {
                $pdo->commit();
                api_json(200, [
                    'success' => true,
                    'checkout_url' => $order['checkout_url'],
                    'reference' => $reference,
                ]);
            }
            if (!in_array($session['status'], ['EXPIRED', 'CANCELED', 'CANCELLED'], true)) {
                $pdo->rollBack();
                api_json(502, ['success' => false, 'message' => 'Xendit returned an unexpected checkout status.']);
            }
            $pdo->prepare("
                UPDATE menu_orders
                SET payment_reference = NULL, checkout_url = NULL
                WHERE id = :id AND payment_status = 'pending'
            ")->execute([':id' => $order['id']]);
            $order['payment_reference'] = null;
            $order['checkout_url'] = null;
        } else {
            $pdo->commit();
            api_json(200, [
                'success' => true,
                'checkout_url' => $order['checkout_url'],
                'reference' => $reference,
            ]);
        }
    }

    $amountPesos = (int) $order['total_pesos'];
    if ($amountPesos < 1 || $amountPesos > intdiv(PHP_INT_MAX, 100)) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'The food order amount cannot be sent to the payment provider.']);
    }
    $confirmationUrl = $baseUrl . '/pages/public/menu/order-confirmation.html?reference=' . rawurlencode($reference);
    if ($provider === 'demo') {
        $checkoutSessionId = 'demo_' . bin2hex(random_bytes(16));
        $checkoutUrl = $baseUrl . '/pages/public/payment/demo-checkout.html?reference=' .
            rawurlencode($reference);
    } elseif ($provider === 'xendit') {
        try {
            $session = api_xendit_create_payment_session(
                $reference,
                $amountPesos,
                $order['payment_method'],
                'Trogon\'s Perch food order ' . $reference,
                $confirmationUrl,
                $baseUrl . '/pages/public/menu/menu.html?payment=cancelled&reference=' .
                    rawurlencode($reference),
                [
                    'order_type' => 'menu_order',
                    'menu_order_reference' => $reference,
                    'user_id' => (string) $user['id'],
                ]
            );
        } catch (RuntimeException $exception) {
            $pdo->rollBack();
            error_log('[Customer Menu Order Payment API] ' . $exception->getMessage());
            api_json(502, [
                'success' => false,
                'message' => $exception->getMessage() . ' Your food order is saved but unpaid; please try again.',
            ]);
        }
        $checkoutSessionId = $session['session_id'];
        $checkoutUrl = $session['checkout_url'];
    } else {
        $secretKey = getenv('PAYMONGO_SECRET_KEY');
        $checkoutPayload = [
            'data' => [
                'attributes' => [
                    'line_items' => [[
                        'name' => 'Trogon\'s Perch food order ' . $reference,
                        'amount' => $amountPesos * 100,
                        'currency' => 'PHP',
                        'quantity' => 1,
                    ]],
                    'payment_method_types' => [$order['payment_method']],
                    'billing' => [
                        'name' => $order['first_name'] . ' ' . $order['last_name'],
                        'email' => $order['email'],
                    ],
                    'success_url' => $confirmationUrl,
                    'cancel_url' => $baseUrl . '/pages/public/menu/menu.html?payment=cancelled&reference=' . rawurlencode($reference),
                    'reference_number' => $reference,
                    'send_email_receipt' => true,
                    'metadata' => [
                        'order_type' => 'menu_order',
                        'menu_order_reference' => $reference,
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
            error_log('[Customer Menu Order Payment API] PayMongo checkout request failed: HTTP ' .
                $providerStatus . ($curlError !== '' ? ' (' . $curlError . ')' : ''));
            $authenticationRejected = in_array($providerStatus, [401, 403], true);
            api_json($authenticationRejected ? 503 : 502, [
                'success' => false,
                'message' => $authenticationRejected
                    ? 'Online payment is temporarily unavailable. No payment was made. Your food order is saved but unpaid; contact the resort before trying again.'
                    : 'Could not start secure checkout. Your food order is saved; please try again.',
            ]);
        }

        $providerResult = json_decode($providerBody, true);
        $checkoutSessionId = $providerResult['data']['id'] ?? null;
        $checkoutUrl = $providerResult['data']['attributes']['checkout_url'] ?? null;
        if (!is_string($checkoutSessionId) || !is_string($checkoutUrl) ||
            filter_var($checkoutUrl, FILTER_VALIDATE_URL) === false ||
            parse_url($checkoutUrl, PHP_URL_HOST) !== 'checkout.paymongo.com') {
            $pdo->rollBack();
            error_log('[Customer Menu Order Payment API] PayMongo returned an invalid checkout response.');
            api_json(502, ['success' => false, 'message' => 'The payment provider returned an invalid checkout session.']);
        }
    }

    $saveStmt = $pdo->prepare("
        UPDATE menu_orders
        SET payment_reference = :payment_reference, checkout_url = :checkout_url
        WHERE id = :id AND status = 'pending_payment' AND payment_status = 'pending'
    ");
    $saveStmt->execute([
        ':payment_reference' => $checkoutSessionId,
        ':checkout_url' => $checkoutUrl,
        ':id' => $order['id'],
    ]);
    if ($saveStmt->rowCount() !== 1) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'The food order changed while checkout was starting. Please try again.']);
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
    api_database_error('Customer Menu Order Payment API', $exception);
} catch (RuntimeException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[Customer Menu Order Payment API] ' . $exception->getMessage());
    api_json(502, ['success' => false, 'message' => 'Xendit could not verify this checkout. Please try again.']);
}
