<?php

require_once __DIR__ . '/../shared/system-settings.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$user = api_require_role('guest');

if ($method === 'GET') {
    $reference = api_query_string('reference');
    if ($reference === '' || strlen($reference) > 32) {
        api_json(422, ['success' => false, 'message' => 'A valid reservation reference is required.']);
    }

    try {
        $pdo = api_database();
        $pdo->beginTransaction();
        $expireStmt = $pdo->prepare("
            UPDATE reservations
            SET status = 'expired'
            WHERE booking_reference = :reference
                AND user_id = :user_id
                AND status = 'pending_payment'
                AND hold_expires_at <= UTC_TIMESTAMP()
        ");
        $expireStmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
        if ($expireStmt->rowCount() > 0) {
            $expiredReservationStmt = $pdo->prepare("
                SELECT id FROM reservations
                WHERE booking_reference = :reference AND user_id = :user_id
            ");
            $expiredReservationStmt->execute([
                ':reference' => $reference,
                ':user_id' => $user['id'],
            ]);
            $expiredReservationId = $expiredReservationStmt->fetchColumn();
            if ($expiredReservationId) {
                $historyStmt = $pdo->prepare("
                    INSERT INTO reservation_status_history
                        (reservation_id, from_status, to_status, changed_by, reason)
                    VALUES (:reservation_id, 'pending_payment', 'expired', NULL, 'Payment hold expired')
                ");
                $historyStmt->execute([':reservation_id' => $expiredReservationId]);
            }
        }
        $pdo->commit();

        $stmt = $pdo->prepare("
            SELECT r.booking_reference, r.room_name_snapshot, r.unit_code_snapshot,
                t.cover_image AS room_cover_image,
                r.guest_first_name, r.guest_last_name, r.guest_email, r.guest_phone,
                r.guest_country, r.check_in,
                COALESCE(r.actual_check_out, r.check_out) AS check_out,
                r.check_out AS booked_check_out, r.actual_check_out, r.actual_check_out_time,
                r.check_in_time, r.check_out_time,
                r.adult_count, r.child_count, r.currency, r.nightly_subtotal_pesos,
                r.airport_transfer, r.airport_transfer_pesos, r.eco_levy_pesos,
                r.additional_charges_pesos, r.total_pesos, r.status, r.hold_expires_at,
                r.special_requests, r.created_at, p.method AS payment_method,
                p.status AS payment_status, p.note AS payment_note
            FROM reservations AS r
            LEFT JOIN accommodation_types AS t
                ON t.id = r.accommodation_type_id
            LEFT JOIN payments AS p
                ON p.id = (
                    SELECT p2.id FROM payments AS p2
                    WHERE p2.reservation_id = r.id
                        AND p2.entry_type = 'payment'
                    ORDER BY p2.id DESC LIMIT 1
                )
            WHERE r.booking_reference = :reference
                AND r.user_id = :user_id
            LIMIT 1
        ");
        $stmt->execute([':reference' => $reference, ':user_id' => $user['id']]);
        $reservation = $stmt->fetch();
        if (!$reservation) {
            api_json(404, ['success' => false, 'message' => 'Reservation not found.']);
        }

        foreach ([
            'adult_count', 'child_count', 'nightly_subtotal_pesos',
            'airport_transfer_pesos', 'eco_levy_pesos',
            'additional_charges_pesos', 'total_pesos',
        ] as $field) {
            $reservation[$field] = (int) $reservation[$field];
        }
        $reservation['airport_transfer'] = (bool) $reservation['airport_transfer'];
        $paymentProvider = str_ends_with((string) $reservation['payment_method'], '_xendit')
            ? 'xendit'
            : (str_ends_with((string) $reservation['payment_method'], '_demo') ? 'demo' : 'paymongo');
        $reservation['test_payment_verification_available'] =
            api_test_checkout_verification_available($paymentProvider);
        api_json(200, ['success' => true, 'reservation' => $reservation]);
    } catch (PDOException $exception) {
        if (isset($pdo) && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Customer Booking Read API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
}

$data = api_request_data();
api_reject_unknown_fields($data, [
    'check_in', 'check_out', 'accommodation_type_id', 'adults', 'children',
    'check_in_time', 'check_out_time', 'guest_first_name', 'guest_last_name',
    'guest_email', 'guest_phone', 'guest_country', 'guest_date_of_birth',
    'airport_transfer', 'special_requests', 'terms_accepted',
]);
api_require_fields($data, [
    'check_in', 'check_out', 'accommodation_type_id', 'adults', 'children',
    'check_in_time', 'check_out_time', 'guest_first_name', 'guest_last_name',
    'guest_email', 'guest_phone', 'guest_country', 'airport_transfer',
    'special_requests', 'terms_accepted',
]);

foreach ([
    'check_in', 'check_out', 'check_in_time', 'check_out_time',
    'guest_first_name', 'guest_last_name', 'guest_email', 'guest_phone',
    'guest_country', 'special_requests',
] as $field) {
    if (!is_string($data[$field])) {
        api_json(422, ['success' => false, 'message' => $field . ' must be a string.']);
    }
    $data[$field] = trim($data[$field]);
}
if (!is_int($data['accommodation_type_id']) || $data['accommodation_type_id'] < 1 ||
    !is_int($data['adults']) || $data['adults'] < 1 ||
    !is_int($data['children']) || $data['children'] < 0 ||
    !is_bool($data['airport_transfer']) || $data['terms_accepted'] !== true) {
    api_json(422, ['success' => false, 'message' => 'Please check the room, guest counts, transfer selection, and terms acceptance.']);
}

$firstName = $data['guest_first_name'];
$lastName = $data['guest_last_name'];
$email = strtolower($data['guest_email']);
$phone = $data['guest_phone'];
$country = $data['guest_country'];
$specialRequests = $data['special_requests'];
if ($firstName === '' || strlen($firstName) > 80 ||
    $lastName === '' || strlen($lastName) > 80 ||
    !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 180 ||
    strlen($phone) > 30 || $country === '' || strlen($country) > 80 ||
    strlen($specialRequests) > 2000) {
    api_json(422, ['success' => false, 'message' => 'Please check the guest details and special requests.']);
}

if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $data['check_in_time']) ||
    !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $data['check_out_time'])) {
    api_json(422, ['success' => false, 'message' => 'Arrival and departure times must be valid 24-hour times.']);
}

$checkIn = api_date($data['check_in'], 'check_in');
$checkOut = api_date($data['check_out'], 'check_out');
$today = new DateTimeImmutable('today', new DateTimeZone('Asia/Manila'));
if ($checkIn < $today || $checkOut <= $checkIn || $checkIn->diff($checkOut)->days > 365) {
    api_json(422, ['success' => false, 'message' => 'The selected stay dates are invalid.']);
}

$dateOfBirth = null;
if (array_key_exists('guest_date_of_birth', $data) && $data['guest_date_of_birth'] !== null) {
    if (!is_string($data['guest_date_of_birth']) || trim($data['guest_date_of_birth']) === '') {
        api_json(422, ['success' => false, 'message' => 'Date of birth must be a valid YYYY-MM-DD date.']);
    }
    $dateOfBirthValue = trim($data['guest_date_of_birth']);
    $dateOfBirthDate = api_date($dateOfBirthValue, 'guest_date_of_birth');
    if ($dateOfBirthDate >= $today) {
        api_json(422, ['success' => false, 'message' => 'Date of birth must be in the past.']);
    }
    $dateOfBirth = $dateOfBirthDate->format('Y-m-d');
}

$transferFeeSetting = getenv('BOOKING_AIRPORT_TRANSFER_PESOS');
if ($transferFeeSetting === false || $transferFeeSetting === '') {
    $transferFeeSetting = '2500';
}
$transferFee = filter_var($transferFeeSetting, FILTER_VALIDATE_INT);
if ($transferFee === false || $transferFee < 0) {
    error_log('[Customer Booking API] Invalid BOOKING_AIRPORT_TRANSFER_PESOS configuration.');
    api_json(500, ['success' => false, 'message' => 'Booking pricing is not configured correctly.']);
}

try {
    $pdo = api_database();
    $settings = api_load_system_settings($pdo);
    $holdExpiresAt = (new DateTimeImmutable('now', new DateTimeZone('UTC')))
        ->modify('+' . $settings['booking_hold_minutes'] . ' minutes')
        ->format('Y-m-d H:i:s');
    $pdo->beginTransaction();

    $typeStmt = $pdo->prepare("
        SELECT id, name, max_guests
        FROM accommodation_types
        WHERE id = :id AND status = 'published'
        FOR UPDATE
    ");
    $typeStmt->execute([':id' => $data['accommodation_type_id']]);
    $type = $typeStmt->fetch();
    if (!$type || $data['adults'] + $data['children'] > (int) $type['max_guests']) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'That room is unavailable for the selected number of guests.']);
    }

    $ratesStmt = $pdo->prepare("
        SELECT stay_date, amount_pesos
        FROM nightly_rates
        WHERE accommodation_type_id = :type_id
            AND is_active = 1
            AND stay_date >= :check_in
            AND stay_date < :check_out
        ORDER BY stay_date
        FOR UPDATE
    ");
    $ratesStmt->execute([
        ':type_id' => $type['id'],
        ':check_in' => $checkIn->format('Y-m-d'),
        ':check_out' => $checkOut->format('Y-m-d'),
    ]);
    $rates = $ratesStmt->fetchAll();
    $nightCount = (int) $checkIn->diff($checkOut)->days;
    if (count($rates) !== $nightCount) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Rates are not configured for every night. Please choose different dates or contact the resort.']);
    }

    $nightlySubtotal = 0;
    foreach ($rates as $rate) {
        $amount = (int) $rate['amount_pesos'];
        if ($amount < 1 || $nightlySubtotal > PHP_INT_MAX - $amount) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The rate configuration is invalid for these dates.']);
        }
        $nightlySubtotal += $amount;
    }
    $transferAmount = $data['airport_transfer'] ? $transferFee : 0;
    $ecoLevy = (int) round(($nightlySubtotal + $transferAmount) * 0.05);
    $additionalCharges = $transferAmount + $ecoLevy;
    if ($nightlySubtotal > PHP_INT_MAX - $additionalCharges) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'The booking total is too large to process.']);
    }
    $total = $nightlySubtotal + $additionalCharges;

    $unitStmt = $pdo->prepare("
        SELECT u.id, u.unit_code
        FROM accommodation_units AS u
        WHERE u.accommodation_type_id = :type_id
            AND u.status = 'active'
            AND NOT EXISTS (
                SELECT 1 FROM availability_blocks AS b
                WHERE b.unit_id = u.id
                    AND b.is_active = 1
                    AND b.starts_on < :check_out_block
                    AND b.ends_on > :check_in_block
            )
            AND NOT EXISTS (
                SELECT 1 FROM reservations AS r
                WHERE r.unit_id = u.id
                    AND r.check_in < :check_out_reservation
                    AND COALESCE(r.actual_check_out, r.check_out) > :check_in_reservation
                    AND (
                        r.status IN ('pending_confirmation','confirmed','checked_in','completed')
                        OR (r.status = 'pending_payment'
                            AND r.hold_expires_at > UTC_TIMESTAMP())
                    )
            )
        ORDER BY u.id
        LIMIT 1
        FOR UPDATE
    ");
    $unitStmt->execute([
        ':type_id' => $type['id'],
        ':check_out_block' => $checkOut->format('Y-m-d'),
        ':check_in_block' => $checkIn->format('Y-m-d'),
        ':check_out_reservation' => $checkOut->format('Y-m-d'),
        ':check_in_reservation' => $checkIn->format('Y-m-d'),
    ]);
    $unit = $unitStmt->fetch();
    if (!$unit) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Sorry, this room was just booked for those dates. Please choose another room or dates.']);
    }

    $reference = 'TP-' . $checkIn->format('Y') . '-' . strtoupper(bin2hex(random_bytes(4)));
    $insertStmt = $pdo->prepare("
        INSERT INTO reservations (
            booking_reference, user_id, booking_channel, accommodation_type_id, unit_id,
            room_name_snapshot, unit_code_snapshot, guest_first_name,
            guest_last_name, guest_email, guest_phone, guest_country,
            guest_date_of_birth, check_in, check_out, check_in_time,
            check_out_time, adult_count, child_count, currency,
            nightly_subtotal_pesos, additional_charges_pesos,
            airport_transfer, airport_transfer_pesos, eco_levy_pesos,
            total_pesos, status, hold_expires_at, special_requests,
            terms_accepted_at
        ) VALUES (
            :reference, :user_id, 'online', :type_id, :unit_id, :room_name,
            :unit_code, :first_name, :last_name, :email, :phone, :country,
            :date_of_birth, :check_in, :check_out, :check_in_time,
            :check_out_time, :adults, :children, 'PHP', :nightly_subtotal,
            :additional_charges, :airport_transfer, :transfer_amount,
            :eco_levy, :total, 'pending_payment',
            :hold_expires_at, :special_requests,
            UTC_TIMESTAMP()
        )
    ");
    $insertStmt->execute([
        ':reference' => $reference,
        ':user_id' => $user['id'],
        ':type_id' => $type['id'],
        ':unit_id' => $unit['id'],
        ':room_name' => $type['name'],
        ':unit_code' => $unit['unit_code'],
        ':first_name' => $firstName,
        ':last_name' => $lastName,
        ':email' => $email,
        ':phone' => $phone !== '' ? $phone : null,
        ':country' => $country,
        ':date_of_birth' => $dateOfBirth,
        ':check_in' => $checkIn->format('Y-m-d'),
        ':check_out' => $checkOut->format('Y-m-d'),
        ':check_in_time' => $data['check_in_time'] . ':00',
        ':check_out_time' => $data['check_out_time'] . ':00',
        ':adults' => $data['adults'],
        ':children' => $data['children'],
        ':nightly_subtotal' => $nightlySubtotal,
        ':additional_charges' => $additionalCharges,
        ':airport_transfer' => $data['airport_transfer'] ? 1 : 0,
        ':transfer_amount' => $transferAmount,
        ':eco_levy' => $ecoLevy,
        ':total' => $total,
        ':hold_expires_at' => $holdExpiresAt,
        ':special_requests' => $specialRequests !== '' ? $specialRequests : null,
    ]);
    $reservationId = (int) $pdo->lastInsertId();

    $nightStmt = $pdo->prepare("
        INSERT INTO reservation_nights (reservation_id, stay_date, amount_pesos)
        VALUES (:reservation_id, :stay_date, :amount)
    ");
    foreach ($rates as $rate) {
        $nightStmt->execute([
            ':reservation_id' => $reservationId,
            ':stay_date' => $rate['stay_date'],
            ':amount' => $rate['amount_pesos'],
        ]);
    }

    $historyStmt = $pdo->prepare("
        INSERT INTO reservation_status_history
            (reservation_id, from_status, to_status, changed_by, reason)
        VALUES (:reservation_id, NULL, 'pending_payment', :user_id, 'Guest started checkout')
    ");
    $historyStmt->execute([':reservation_id' => $reservationId, ':user_id' => $user['id']]);
    api_audit($pdo, $user['id'], 'reservation.created', 'reservation', $reference, [
        'status' => 'pending_payment',
        'total_pesos' => $total,
        'payment_provider' => api_online_payment_provider() ?? 'unavailable',
        'payment_method_selection' => 'not_selected',
    ]);
    $pdo->commit();

    api_json(201, [
        'success' => true,
        'reservation' => [
            'reference' => $reference,
            'room_name' => $type['name'],
            'unit_code' => $unit['unit_code'],
            'check_in' => $checkIn->format('Y-m-d'),
            'check_out' => $checkOut->format('Y-m-d'),
            'nights' => $nightCount,
            'adult_count' => $data['adults'],
            'child_count' => $data['children'],
            'nightly_subtotal_pesos' => $nightlySubtotal,
            'airport_transfer_pesos' => $transferAmount,
            'eco_levy_pesos' => $ecoLevy,
            'total_pesos' => $total,
            'status' => 'pending_payment',
        ],
    ]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Customer Booking Create API', $exception);
}
