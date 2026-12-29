<?php

require_once __DIR__ . '/http.php';

function api_paymongo_paid_checkout(string $sessionId, string $reference, string $mode): ?array
{
    $secretKey = getenv('PAYMONGO_SECRET_KEY');
    if (!is_string($secretKey) || $secretKey === '' ||
        !preg_match('/^cs_[A-Za-z0-9]+$/', $sessionId) ||
        !in_array($mode, ['test', 'live'], true)) {
        throw new RuntimeException('PayMongo checkout verification is not configured correctly.');
    }

    $curl = curl_init('https://api.paymongo.com/v1/checkout_sessions/' . rawurlencode($sessionId));
    if ($curl === false) {
        throw new RuntimeException('Could not initialize PayMongo checkout verification.');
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
        error_log('[PayMongo Checkout Verification] Provider request failed with HTTP ' . $status .
            ($curlError !== '' ? ': ' . $curlError : '.'));
        throw new RuntimeException('PayMongo could not verify this checkout yet.');
    }

    $payload = json_decode($response, true);
    $session = is_array($payload) ? ($payload['data'] ?? null) : null;
    $attributes = is_array($session) ? ($session['attributes'] ?? null) : null;
    if (!is_array($session) || ($session['id'] ?? null) !== $sessionId ||
        ($session['type'] ?? null) !== 'checkout_session' ||
        !is_array($attributes) || ($attributes['reference_number'] ?? null) !== $reference) {
        error_log('[PayMongo Checkout Verification] Provider returned an incomplete or mismatched checkout session.');
        throw new RuntimeException('PayMongo returned an invalid checkout response.');
    }

    $liveMode = $attributes['livemode'] ?? null;
    if (!is_bool($liveMode) || $liveMode !== ($mode === 'live')) {
        error_log('[PayMongo Checkout Verification] Checkout mode did not match server configuration.');
        throw new RuntimeException('The checkout mode does not match the payment configuration.');
    }

    foreach (is_array($attributes['payments'] ?? null) ? $attributes['payments'] : [] as $payment) {
        $paymentAttributes = $payment['attributes'] ?? null;
        if (!is_array($paymentAttributes) || ($paymentAttributes['status'] ?? '') !== 'paid') {
            continue;
        }
        if (!is_string($payment['id'] ?? null) ||
            !is_int($paymentAttributes['amount'] ?? null) ||
            !is_string($paymentAttributes['currency'] ?? null) ||
            !is_bool($paymentAttributes['livemode'] ?? null) ||
            $paymentAttributes['livemode'] !== ($mode === 'live')) {
            error_log('[PayMongo Checkout Verification] Paid payment details were incomplete.');
            throw new RuntimeException('PayMongo returned incomplete payment details.');
        }

        return [
            'payment_id' => $payment['id'],
            'amount' => $paymentAttributes['amount'],
            'currency' => $paymentAttributes['currency'],
        ];
    }

    return null;
}
