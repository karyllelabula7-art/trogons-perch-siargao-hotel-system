<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PATCH'], true)) {
    header('Allow: GET, POST, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$admin = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();

if ($method === 'GET') {
    try {
        $pdo->beginTransaction();
        $expiredStmt = $pdo->query("
            SELECT id
            FROM reservations
            WHERE status = 'pending_payment'
                AND hold_expires_at IS NOT NULL
                AND hold_expires_at <= UTC_TIMESTAMP()
            FOR UPDATE
        ");
        $expireReservation = $pdo->prepare("
            UPDATE reservations
            SET status = 'expired'
            WHERE id = :id AND status = 'pending_payment'
                AND hold_expires_at <= UTC_TIMESTAMP()
        ");
        $expireHistory = $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, 'pending_payment', 'expired', NULL, 'Payment hold expired')
        ");
        foreach ($expiredStmt->fetchAll(PDO::FETCH_COLUMN) as $reservationId) {
            $expireReservation->execute([':id' => $reservationId]);
            if ($expireReservation->rowCount() > 0) {
                $expireHistory->execute([':reservation_id' => $reservationId]);
            }
        }
        $pdo->commit();
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Reservation Hold Expiration', $exception);
    }
}

if ($method === 'POST') {
    $data = api_request_data();
    $fields = [
        'accommodation_type_id', 'adults', 'children', 'check_in', 'check_out',
        'check_in_time', 'check_out_time', 'guest_first_name', 'guest_last_name',
        'guest_email', 'guest_phone', 'guest_country', 'airport_transfer',
        'special_requests', 'terms_accepted', 'payment_collected', 'payment_reference',
    ];
    api_reject_unknown_fields($data, $fields);
    api_require_fields($data, $fields);

    foreach ([
        'check_in', 'check_out', 'check_in_time', 'check_out_time',
        'guest_first_name', 'guest_last_name', 'guest_email', 'guest_country',
    ] as $field) {
        if (!is_string($data[$field])) {
            api_json(422, ['success' => false, 'message' => $field . ' must be a string.']);
        }
        $data[$field] = trim($data[$field]);
    }

    if (!is_int($data['accommodation_type_id']) || $data['accommodation_type_id'] < 1 ||
        !is_int($data['adults']) || $data['adults'] < 1 ||
        !is_int($data['children']) || $data['children'] < 0 ||
        !is_bool($data['airport_transfer']) ||
        !is_bool($data['terms_accepted']) || $data['terms_accepted'] !== true ||
        !is_bool($data['payment_collected'])) {
        api_json(422, ['success' => false, 'message' => 'Please check the room, guest counts, terms, and payment selection.']);
    }

    $phone = api_body_string($data, 'guest_phone', false);
    $specialRequests = api_body_string($data, 'special_requests', false);
    $paymentReference = api_body_string($data, 'payment_reference', false);
    $firstName = $data['guest_first_name'];
    $lastName = $data['guest_last_name'];
    $email = strtolower($data['guest_email']);
    $country = $data['guest_country'];
    if ($firstName === '' || strlen($firstName) > 80 ||
        $lastName === '' || strlen($lastName) > 80 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 180 ||
        ($phone !== null && strlen($phone) > 30) ||
        $country === '' || strlen($country) > 80 ||
        ($specialRequests !== null && strlen($specialRequests) > 2000) ||
        ($paymentReference !== null && strlen($paymentReference) > 160) ||
        (!$data['payment_collected'] && $paymentReference !== null)) {
        api_json(422, ['success' => false, 'message' => 'Please check the guest details, special requests, and payment reference.']);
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

    $transferFeeSetting = getenv('BOOKING_AIRPORT_TRANSFER_PESOS');
    if ($transferFeeSetting === false || $transferFeeSetting === '') {
        $transferFeeSetting = '2500';
    }
    $transferFee = filter_var($transferFeeSetting, FILTER_VALIDATE_INT);
    if ($transferFee === false || $transferFee < 0) {
        error_log('[Admin Reservation Create API] Invalid BOOKING_AIRPORT_TRANSFER_PESOS configuration.');
        api_json(500, ['success' => false, 'message' => 'Booking pricing is not configured correctly.']);
    }

    try {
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
        if ($nightlySubtotal > PHP_INT_MAX - $transferAmount) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The booking total is too large to process.']);
        }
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
            api_json(409, ['success' => false, 'message' => 'No room is available for those dates. The inventory may have just changed; refresh availability and try again.']);
        }

        $reference = 'TP-' . $checkIn->format('Y') . '-' . strtoupper(bin2hex(random_bytes(6)));
        $insertStmt = $pdo->prepare("
            INSERT INTO reservations (
                booking_reference, user_id, booking_channel, accommodation_type_id, unit_id,
                room_name_snapshot, unit_code_snapshot, guest_first_name,
                guest_last_name, guest_email, guest_phone, guest_country,
                check_in, check_out, check_in_time, check_out_time,
                adult_count, child_count, currency, nightly_subtotal_pesos,
                additional_charges_pesos, airport_transfer, airport_transfer_pesos,
                eco_levy_pesos, total_pesos, status, hold_expires_at,
                special_requests, terms_accepted_at
            ) VALUES (
                :reference, NULL, 'front_desk', :type_id, :unit_id,
                :room_name, :unit_code, :first_name, :last_name, :email,
                :phone, :country, :check_in, :check_out, :check_in_time,
                :check_out_time, :adults, :children, 'PHP', :nightly_subtotal,
                :additional_charges, :airport_transfer, :transfer_amount,
                :eco_levy, :total, 'confirmed', NULL, :special_requests,
                UTC_TIMESTAMP()
            )
        ");
        $insertStmt->execute([
            ':reference' => $reference,
            ':type_id' => $type['id'],
            ':unit_id' => $unit['id'],
            ':room_name' => $type['name'],
            ':unit_code' => $unit['unit_code'],
            ':first_name' => $firstName,
            ':last_name' => $lastName,
            ':email' => $email,
            ':phone' => $phone,
            ':country' => $country,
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
            ':special_requests' => $specialRequests,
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

        $paymentCollected = $data['payment_collected'];
        $paymentStmt = $pdo->prepare("
            INSERT INTO payments (
                reservation_id, entry_type, method, amount_pesos, status,
                external_reference, note, recorded_by, verified_by, verified_at
            ) VALUES (
                :reservation_id, 'payment', 'cash_on_arrival', :amount_pesos,
                :status, :external_reference, :note, :recorded_by,
                :verified_by, :verified_at
            )
        ");
        $paymentStmt->execute([
            ':reservation_id' => $reservationId,
            ':amount_pesos' => $total,
            ':status' => $paymentCollected ? 'verified' : 'pending',
            ':external_reference' => $paymentCollected ? $paymentReference : null,
            ':note' => $paymentCollected
                ? 'Full cash payment received at front desk'
                : 'Payment due at property',
            ':recorded_by' => $admin['id'],
            ':verified_by' => $paymentCollected ? $admin['id'] : null,
            ':verified_at' => $paymentCollected ? gmdate('Y-m-d H:i:s') : null,
        ]);

        $historyStmt = $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, NULL, 'confirmed', :admin_id, 'Front desk booking created by admin')
        ");
        $historyStmt->execute([
            ':reservation_id' => $reservationId,
            ':admin_id' => $admin['id'],
        ]);
        api_audit($pdo, $admin['id'], 'reservation.created', 'reservation', $reference, [
            'booking_channel' => 'front_desk',
            'status' => 'confirmed',
            'total_pesos' => $total,
            'payment_status' => $paymentCollected ? 'verified' : 'pending',
        ]);
        $pdo->commit();

        api_json(201, [
            'success' => true,
            'message' => $paymentCollected
                ? 'Front desk reservation confirmed and cash payment recorded.'
                : 'Front desk reservation confirmed. Payment is due at the property.',
            'reservation' => [
                'reference' => $reference,
                'booking_channel' => 'front_desk',
                'room_name' => $type['name'],
                'unit_code' => $unit['unit_code'],
                'check_in' => $checkIn->format('Y-m-d'),
                'check_out' => $checkOut->format('Y-m-d'),
                'nights' => $nightCount,
                'nightly_subtotal_pesos' => $nightlySubtotal,
                'additional_charges_pesos' => $additionalCharges,
                'total_pesos' => $total,
                'status' => 'confirmed',
                'payment_status' => $paymentCollected ? 'verified' : 'pending',
            ],
        ]);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Reservation Create API', $exception);
    }
}

if ($method === 'PATCH') {
    $data = api_request_data();
    api_reject_unknown_fields($data, ['reference', 'status', 'reason']);
    api_require_fields($data, ['reference', 'status', 'reason']);
    $reference = api_body_string($data, 'reference');
    $nextStatus = api_body_string($data, 'status');
    $reason = api_body_string($data, 'reason');
    if (mb_strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference) ||
        mb_strlen($reason) > 500 ||
        !in_array($nextStatus, ['confirmed', 'checked_in', 'completed', 'cancelled'], true)) {
        api_json(422, ['success' => false, 'message' => 'The reservation status or reason is invalid.']);
    }

    try {
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("
            SELECT id, status, unit_id, check_in, check_out,
                actual_check_out, total_pesos
            FROM reservations
            WHERE booking_reference = :reference
            FOR UPDATE
        ");
        $stmt->execute([':reference' => $reference]);
        $reservation = $stmt->fetch();
        if (!$reservation) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Reservation not found.']);
        }

        $transitions = [
            'pending_payment' => ['cancelled'],
            'pending_confirmation' => ['confirmed', 'cancelled'],
            'confirmed' => ['checked_in', 'cancelled'],
            'checked_in' => ['completed'],
            'completed' => [],
            'cancelled' => [],
            'expired' => [],
        ];
        $currentStatus = $reservation['status'];
        if (!in_array($nextStatus, $transitions[$currentStatus] ?? [], true)) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'This reservation status transition is not allowed.']);
        }

        $today = (new DateTimeImmutable('today', new DateTimeZone('Asia/Manila')))->format('Y-m-d');
        if ($nextStatus === 'checked_in' && $reservation['check_in'] > $today) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'A reservation can only be marked Checked In on or after its check-in date.']);
        }
        $effectiveCheckOut = $reservation['actual_check_out'] ?? $reservation['check_out'];
        if ($nextStatus === 'completed' && $effectiveCheckOut > $today) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'A stay can only be marked Completed on or after its check-out date.']);
        }

        if ($currentStatus === 'pending_confirmation' && $nextStatus === 'confirmed') {
            $cashDueStmt = $pdo->prepare("
                SELECT EXISTS (
                    SELECT 1
                    FROM payments
                    WHERE reservation_id = :reservation_id
                        AND entry_type = 'payment'
                        AND method = 'cash_on_arrival'
                        AND status = 'pending'
                )
            ");
            $cashDueStmt->execute([':reservation_id' => $reservation['id']]);
            $cashDueAtProperty = (bool) $cashDueStmt->fetchColumn();

            $paidStmt = $pdo->prepare("
                SELECT COALESCE(SUM(CASE
                    WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                    WHEN entry_type = 'refund' AND status = 'verified' THEN -amount_pesos
                    ELSE 0
                END), 0)
                FROM payments
                WHERE reservation_id = :reservation_id
            ");
            $paidStmt->execute([':reservation_id' => $reservation['id']]);
            if (!$cashDueAtProperty &&
                (int) $paidStmt->fetchColumn() < (int) $reservation['total_pesos']) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'This online booking cannot be approved until its full payment is verified.']);
            }

            $unitStmt = $pdo->prepare("
                SELECT id
                FROM accommodation_units
                WHERE id = :unit_id AND status = 'active'
                FOR UPDATE
            ");
            $unitStmt->execute([':unit_id' => $reservation['unit_id']]);
            if (!$unitStmt->fetchColumn()) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'The assigned room is no longer active. Review the payment and refund before resolving this booking.']);
            }

            $conflictStmt = $pdo->prepare("
                SELECT EXISTS (
                    SELECT 1
                    FROM availability_blocks AS b
                    WHERE b.unit_id = :block_unit
                        AND b.is_active = 1
                        AND b.starts_on < :block_check_out
                        AND b.ends_on > :block_check_in
                ) OR EXISTS (
                    SELECT 1
                    FROM reservations AS r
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
                ':block_unit' => $reservation['unit_id'],
                ':block_check_out' => $reservation['check_out'],
                ':block_check_in' => $reservation['check_in'],
                ':reservation_unit' => $reservation['unit_id'],
                ':reservation_id' => $reservation['id'],
                ':reservation_check_out' => $reservation['check_out'],
                ':reservation_check_in' => $reservation['check_in'],
            ]);
            if ((bool) $conflictStmt->fetchColumn()) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'The room is no longer available for these dates. Resolve the booking and arrange a refund if payment was received.']);
            }
        }

        $pdo->prepare("
            UPDATE reservations
            SET status = :status, hold_expires_at = NULL
            WHERE id = :id
        ")->execute([
            ':status' => $nextStatus,
            ':id' => $reservation['id'],
        ]);
        if ($nextStatus === 'cancelled' &&
            in_array($currentStatus, ['pending_confirmation', 'confirmed'], true)) {
            $pdo->prepare("
                UPDATE payments
                SET status = 'failed', note = 'Reservation cancelled before cash collection'
                WHERE reservation_id = :reservation_id
                    AND entry_type = 'payment'
                    AND method = 'cash_on_arrival'
                    AND status = 'pending'
            ")->execute([':reservation_id' => $reservation['id']]);
        }
        $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, :from_status, :to_status, :admin_id, :reason)
        ")->execute([
            ':reservation_id' => $reservation['id'],
            ':from_status' => $currentStatus,
            ':to_status' => $nextStatus,
            ':admin_id' => $admin['id'],
            ':reason' => $reason,
        ]);
        api_audit($pdo, $admin['id'], 'reservation.status_changed', 'reservation', $reference, [
            'from_status' => $currentStatus,
            'to_status' => $nextStatus,
            'reason' => $reason,
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Reservation status updated.']);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Reservation Update API', $exception);
    }
}

$reference = api_query_string('reference');

if ($reference !== '') {
    if (mb_strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference)) {
        api_json(422, ['success' => false, 'message' => 'Invalid booking reference.']);
    }

    try {
        $reservationStmt = $pdo->prepare("
            SELECT r.*, t.name AS accommodation_name, u.unit_code
            FROM reservations AS r
            JOIN accommodation_types AS t ON t.id = r.accommodation_type_id
            JOIN accommodation_units AS u ON u.id = r.unit_id
            WHERE r.booking_reference = :reference
            LIMIT 1
        ");
        $reservationStmt->execute([':reference' => $reference]);
        $reservation = $reservationStmt->fetch();
        if (!$reservation) {
            api_json(404, ['success' => false, 'message' => 'Reservation not found.']);
        }

        foreach ([
            'adult_count', 'child_count', 'nightly_subtotal_pesos',
            'additional_charges_pesos', 'total_pesos',
        ] as $field) {
            $reservation[$field] = (int) $reservation[$field];
        }

        $paymentStmt = $pdo->prepare("
            SELECT id, entry_type, method, amount_pesos, status, external_reference, note, created_at, verified_at
            FROM payments
            WHERE reservation_id = :reservation_id
            ORDER BY created_at, id
        ");
        $paymentStmt->execute([':reservation_id' => $reservation['id']]);
        $payments = array_map(static function (array $payment): array {
            $payment['id'] = (int) $payment['id'];
            $payment['amount_pesos'] = (int) $payment['amount_pesos'];
            return $payment;
        }, $paymentStmt->fetchAll());

        $financialStmt = $pdo->prepare("
            SELECT
                COALESCE(SUM(CASE
                    WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                    WHEN entry_type = 'refund' AND status = 'verified' THEN -amount_pesos
                    ELSE 0
                END), 0) AS net_paid,
                COALESCE(SUM(CASE
                    WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                    ELSE 0
                END), 0) AS collected,
                COALESCE(SUM(CASE
                    WHEN entry_type = 'refund' AND status = 'verified' THEN amount_pesos
                    ELSE 0
                END), 0) AS refunded,
                COALESCE(SUM(CASE
                    WHEN entry_type = 'refund' AND status = 'pending' THEN amount_pesos
                    ELSE 0
                END), 0) AS pending_refunds
            FROM payments
            WHERE reservation_id = :reservation_id
        ");
        $financialStmt->execute([':reservation_id' => $reservation['id']]);
        $financial = $financialStmt->fetch();
        $netPaid = (int) $financial['net_paid'];
        $collected = (int) $financial['collected'];
        $refunded = (int) $financial['refunded'];
        $pendingRefunds = (int) $financial['pending_refunds'];

        $historyStmt = $pdo->prepare("
            SELECT from_status, to_status, reason, created_at
            FROM reservation_status_history
            WHERE reservation_id = :reservation_id
            ORDER BY created_at DESC, id DESC
        ");
        $historyStmt->execute([':reservation_id' => $reservation['id']]);

        api_json(200, [
            'success' => true,
            'reservation' => $reservation,
            'payments' => $payments,
            'financials' => [
                'net_paid_pesos' => $netPaid,
                'collected_pesos' => $collected,
                'refunded_pesos' => $refunded,
                'pending_refunds_pesos' => $pendingRefunds,
                'balance_pesos' => max(0, (int) $reservation['total_pesos'] - $netPaid),
                'refundable_pesos' => max(0, $collected - $refunded - $pendingRefunds),
            ],
            'history' => $historyStmt->fetchAll(),
        ]);
    } catch (PDOException $exception) {
        api_database_error('Admin Reservation Detail API', $exception);
    }
}

$page = api_query_integer('page', 1);
$pageSize = api_query_integer('page_size', 25);
$status = api_query_string('status');
$bookingChannel = api_query_string('booking_channel');
$search = api_query_string('search');

if ($page === null || $page < 1 || $pageSize === null || $pageSize < 1 || $pageSize > 100 ||
    !in_array($status, ['', 'pending_payment', 'pending_confirmation', 'confirmed', 'checked_in', 'completed', 'cancelled', 'expired'], true) ||
    !in_array($bookingChannel, ['', 'online', 'front_desk'], true) ||
    mb_strlen($search) > 180) {
    api_json(422, ['success' => false, 'message' => 'Invalid page, page_size, status, booking_channel, or search value.']);
}

$offset = ($page - 1) * $pageSize;

try {
    $pdo = api_database();
    $statusStmt = $pdo->query("
        SELECT status, COUNT(*) AS total
        FROM reservations
        GROUP BY status
    ");
    $statusCounts = array_fill_keys(
        ['pending_payment', 'pending_confirmation', 'confirmed', 'checked_in', 'completed', 'cancelled', 'expired'],
        0
    );
    foreach ($statusStmt->fetchAll() as $statusRow) {
        $statusCounts[$statusRow['status']] = (int) $statusRow['total'];
    }

    $where = [];
    if ($status !== '') {
        $where[] = 'r.status = :status_filter';
    }
    if ($bookingChannel !== '') {
        $where[] = 'r.booking_channel = :booking_channel_filter';
    }
    if ($search !== '') {
        $where[] = "(
            r.booking_reference LIKE :search_reference
            OR r.guest_first_name LIKE :search_first_name
            OR r.guest_last_name LIKE :search_last_name
            OR r.guest_email LIKE :search_email
            OR r.room_name_snapshot LIKE :search_room
        )";
    }
    $whereSql = $where === [] ? '' : ' WHERE ' . implode(' AND ', $where);
    $filterParams = [];
    if ($status !== '') {
        $filterParams[':status_filter'] = $status;
    }
    if ($bookingChannel !== '') {
        $filterParams[':booking_channel_filter'] = $bookingChannel;
    }
    if ($search !== '') {
        $searchValue = '%' . $search . '%';
        foreach ([':search_reference', ':search_first_name', ':search_last_name', ':search_email', ':search_room'] as $placeholder) {
            $filterParams[$placeholder] = $searchValue;
        }
    }
    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM reservations AS r$whereSql");
    foreach ($filterParams as $placeholder => $value) {
        $countStmt->bindValue($placeholder, $value);
    }
    $countStmt->execute();
    $total = (int) $countStmt->fetchColumn();

    $stmt = $pdo->prepare("
        SELECT r.unit_id, r.booking_reference, r.booking_channel, r.room_name_snapshot, r.unit_code_snapshot,
            r.guest_first_name, r.guest_last_name, r.guest_email, r.guest_phone,
            r.check_in, r.check_out AS booked_check_out,
            COALESCE(r.actual_check_out, r.check_out) AS check_out,
            r.actual_check_out, r.actual_check_out_time, r.adult_count, r.child_count, r.currency,
            r.total_pesos, r.status, r.hold_expires_at,
            (r.status = 'pending_payment' AND r.hold_expires_at > UTC_TIMESTAMP()) AS payment_hold_active,
            r.created_at,
            COALESCE(p.net_paid_pesos, 0) AS net_paid_pesos
        FROM reservations AS r
        LEFT JOIN (
            SELECT reservation_id, SUM(
                CASE
                    WHEN entry_type = 'payment' THEN amount_pesos
                    ELSE -amount_pesos
                END
            ) AS net_paid_pesos
            FROM payments
            WHERE status = 'verified'
            GROUP BY reservation_id
        ) AS p ON p.reservation_id = r.id
        $whereSql
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT :limit OFFSET :offset
    ");
    foreach ($filterParams as $placeholder => $value) {
        $stmt->bindValue($placeholder, $value);
    }
    $stmt->bindValue(':limit', $pageSize, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $reservations = array_map(static function (array $row): array {
        foreach (['unit_id', 'adult_count', 'child_count', 'total_pesos', 'net_paid_pesos'] as $field) {
            $row[$field] = (int) $row[$field];
        }
        return $row;
    }, $stmt->fetchAll());

    api_json(200, [
        'success' => true,
        'reservations' => $reservations,
        'pagination' => [
            'page' => $page,
            'page_size' => $pageSize,
            'total' => $total,
            'pages' => (int) ceil($total / $pageSize),
        ],
        'status_counts' => $statusCounts,
    ]);
} catch (PDOException $exception) {
    api_database_error('Admin Reservations API', $exception);
}
