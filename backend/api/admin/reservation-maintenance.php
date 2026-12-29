<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('PATCH');
$admin = api_require_admin_write();
$pdo = api_database();
$data = api_request_data();
$action = api_body_string($data, 'action');
$reference = api_body_string($data, 'reference');
$reason = trim(api_body_string($data, 'reason'));

if (mb_strlen($reference) > 32 || !preg_match('/^[A-Za-z0-9-]+$/', $reference) ||
    $reason === '' || mb_strlen($reason) > 500) {
    api_json(422, ['success' => false, 'message' => 'The booking reference or reason is invalid.']);
}

$manilaTimezone = new DateTimeZone('Asia/Manila');
$now = new DateTimeImmutable('now', $manilaTimezone);
$today = $now->format('Y-m-d');

if ($action === 'early_checkout') {
    api_reject_unknown_fields($data, [
        'action', 'reference', 'reason', 'actual_check_out', 'actual_check_out_time',
    ]);
    api_require_fields($data, ['actual_check_out', 'actual_check_out_time']);
    $actualCheckOut = api_date(api_body_string($data, 'actual_check_out'), 'actual_check_out')
        ->format('Y-m-d');
    $actualCheckOutTime = api_body_string($data, 'actual_check_out_time');
    if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $actualCheckOutTime)) {
        api_json(422, ['success' => false, 'message' => 'Actual check-out time must be a valid 24-hour time.']);
    }
} elseif ($action === 'edit') {
    api_reject_unknown_fields($data, [
        'action', 'reference', 'reason', 'unit_id', 'check_in', 'check_out',
        'guest_first_name', 'guest_last_name', 'guest_email', 'guest_phone',
        'guest_country', 'guest_date_of_birth', 'adult_count', 'child_count', 'special_requests',
    ]);
    api_require_fields($data, [
        'unit_id', 'check_in', 'check_out', 'guest_first_name', 'guest_last_name',
        'guest_email', 'guest_country', 'adult_count', 'child_count',
    ]);
    $unitId = api_body_integer($data, 'unit_id');
    $checkIn = api_date(api_body_string($data, 'check_in'), 'check_in');
    $checkOut = api_date(api_body_string($data, 'check_out'), 'check_out');
    $firstName = api_body_string($data, 'guest_first_name');
    $lastName = api_body_string($data, 'guest_last_name');
    $email = strtolower(api_body_string($data, 'guest_email'));
    $phone = api_body_string($data, 'guest_phone', false);
    $country = api_body_string($data, 'guest_country');
    $dateOfBirthValue = api_body_string($data, 'guest_date_of_birth', false);
    $adults = api_body_integer($data, 'adult_count');
    $children = api_body_integer($data, 'child_count');
    $specialRequests = api_body_string($data, 'special_requests', false);

    if ($unitId < 1 || $checkOut <= $checkIn ||
        $checkIn->diff($checkOut)->days > 365 ||
        mb_strlen($firstName) > 80 || mb_strlen($lastName) > 80 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 180 ||
        ($phone !== null && mb_strlen($phone) > 30) || mb_strlen($country) > 80 ||
        $adults < 1 || $children < 0 ||
        ($specialRequests !== null && mb_strlen($specialRequests) > 2000) ||
        $reason === '') {
        api_json(422, ['success' => false, 'message' => 'Check the guest, room, and stay details. The dates must form a valid stay and the reason is required.']);
    }
    $dateOfBirth = $dateOfBirthValue !== null
        ? api_date($dateOfBirthValue, 'guest_date_of_birth')->format('Y-m-d')
        : null;
    if ($dateOfBirth !== null && $dateOfBirth >= $today) {
        api_json(422, ['success' => false, 'message' => 'Date of birth must be in the past.']);
    }
} else {
    api_json(422, ['success' => false, 'message' => 'Action must be edit or early_checkout.']);
}

try {
    $pdo->beginTransaction();
    $reservationStmt = $pdo->prepare("
        SELECT *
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

    if ($action === 'early_checkout') {
        if ($reservation['status'] !== 'checked_in' || $reservation['actual_check_out'] !== null) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'Only a checked-in reservation without a recorded checkout can be checked out early.']);
        }
        if ($actualCheckOut <= $reservation['check_in'] ||
            $actualCheckOut >= $reservation['check_out'] ||
            $actualCheckOut > $today) {
            $pdo->rollBack();
            api_json(422, ['success' => false, 'message' => 'Early check-out must be after check-in, before the booked check-out, and no later than today.']);
        }
        $actualCheckOutDateTime = new DateTimeImmutable(
            $actualCheckOut . ' ' . $actualCheckOutTime,
            $manilaTimezone
        );
        if ($actualCheckOutDateTime > $now) {
            $pdo->rollBack();
            api_json(422, ['success' => false, 'message' => 'Actual check-out time cannot be in the future.']);
        }

        $pdo->prepare("
            UPDATE reservations
            SET actual_check_out = :actual_check_out,
                actual_check_out_time = :actual_check_out_time,
                status = 'completed'
            WHERE id = :id
        ")->execute([
            ':actual_check_out' => $actualCheckOut,
            ':actual_check_out_time' => $actualCheckOutTime . ':00',
            ':id' => $reservation['id'],
        ]);
        $historyReason = 'Early checkout recorded: ' . $actualCheckOut . ' ' .
            $actualCheckOutTime . ' · ' . $reason;
        $pdo->prepare("
            INSERT INTO reservation_status_history
                (reservation_id, from_status, to_status, changed_by, reason)
            VALUES (:reservation_id, 'checked_in', 'completed', :admin_id, :reason)
        ")->execute([
            ':reservation_id' => $reservation['id'],
            ':admin_id' => $admin['id'],
            ':reason' => mb_substr($historyReason, 0, 500),
        ]);
        api_audit($pdo, $admin['id'], 'reservation.early_checkout_recorded', 'reservation', $reference, [
            'booked_check_out' => $reservation['check_out'],
            'actual_check_out' => $actualCheckOut,
            'actual_check_out_time' => $actualCheckOutTime,
            'original_total_pesos_preserved' => (int) $reservation['total_pesos'],
            'reason' => $reason,
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'message' => 'Early checkout recorded. The room is released from the actual checkout date; the original charge is unchanged. Record any approved refund separately.',
        ]);
    }

    if (!in_array($reservation['status'], ['pending_payment', 'pending_confirmation', 'confirmed'], true) ||
        $reservation['actual_check_out'] !== null) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Only reservations that have not checked in can be edited.']);
    }
    if ($reservation['status'] === 'pending_payment') {
        if ($reservation['hold_expires_at'] === null ||
            strtotime($reservation['hold_expires_at'] . ' UTC') <= time()) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'This payment hold has expired; start a new booking instead of editing it.']);
        }
        $checkoutStmt = $pdo->prepare("
            SELECT checkout_url
            FROM payments
            WHERE reservation_id = :reservation_id
                AND entry_type = 'payment' AND status = 'pending'
            ORDER BY id DESC
            LIMIT 1
        ");
        $checkoutStmt->execute([':reservation_id' => $reservation['id']]);
        $checkoutUrl = $checkoutStmt->fetchColumn();
        if (is_string($checkoutUrl) && $checkoutUrl !== '') {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'This reservation already has an online checkout in progress. Finish or cancel that checkout before editing.']);
        }
    }

    $unitStmt = $pdo->prepare("
        SELECT u.id, u.unit_code, u.status AS unit_status,
            t.id AS accommodation_type_id, t.name AS accommodation_name,
            t.max_guests, t.status AS accommodation_status
        FROM accommodation_units AS u
        JOIN accommodation_types AS t ON t.id = u.accommodation_type_id
        WHERE u.id = :unit_id
        FOR UPDATE
    ");
    $unitStmt->execute([':unit_id' => $unitId]);
    $unit = $unitStmt->fetch();
    if (!$unit) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'The selected room unit does not exist.']);
    }
    $sameUnit = (int) $unit['id'] === (int) $reservation['unit_id'];
    if ((!$sameUnit && $unit['unit_status'] !== 'active') ||
        (!$sameUnit && $unit['accommodation_status'] !== 'published')) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'A new room assignment must use an active unit in a published room type.']);
    }
    if ($adults + $children > (int) $unit['max_guests']) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'Guest count exceeds the selected room capacity.']);
    }

    $checkInValue = $checkIn->format('Y-m-d');
    $checkOutValue = $checkOut->format('Y-m-d');
    $stayChanged = $checkInValue !== $reservation['check_in'] ||
        $checkOutValue !== $reservation['check_out'];
    $roomChanged = (int) $unit['id'] !== (int) $reservation['unit_id'];
    if (($stayChanged || $roomChanged) && $checkInValue < $today) {
        $pdo->rollBack();
        api_json(422, ['success' => false, 'message' => 'A changed stay must start today or later.']);
    }

    if ($stayChanged || $roomChanged) {
        $unitLocks = $pdo->prepare("
            SELECT id FROM accommodation_units
            WHERE id IN (:current_unit_id, :target_unit_id)
            ORDER BY id
            FOR UPDATE
        ");
        $unitLocks->execute([
            ':current_unit_id' => $reservation['unit_id'],
            ':target_unit_id' => $unit['id'],
        ]);
        $blockStmt = $pdo->prepare("
            SELECT id
            FROM availability_blocks
            WHERE unit_id = :unit_id
                AND is_active = 1
                AND starts_on < :check_out
                AND ends_on > :check_in
            LIMIT 1
            FOR UPDATE
        ");
        $blockStmt->execute([
            ':unit_id' => $unit['id'],
            ':check_out' => $checkOutValue,
            ':check_in' => $checkInValue,
        ]);
        if ($blockStmt->fetchColumn()) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The selected room has a maintenance or owner block during those dates.']);
        }

        $conflictStmt = $pdo->prepare("
            SELECT id
            FROM reservations
            WHERE unit_id = :unit_id
                AND id <> :reservation_id
                AND check_in < :check_out
                AND COALESCE(actual_check_out, check_out) > :check_in
                AND (
                    status IN ('pending_confirmation','confirmed','checked_in','completed')
                    OR (status = 'pending_payment' AND hold_expires_at > UTC_TIMESTAMP())
                )
            LIMIT 1
            FOR UPDATE
        ");
        $conflictStmt->execute([
            ':unit_id' => $unit['id'],
            ':reservation_id' => $reservation['id'],
            ':check_out' => $checkOutValue,
            ':check_in' => $checkInValue,
        ]);
        if ($conflictStmt->fetchColumn()) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The selected room is already booked or held for part of those dates.']);
        }
    }

    $pricingChanged = $checkInValue !== $reservation['check_in'] ||
        $checkOutValue !== $reservation['check_out'] ||
        (int) $unit['accommodation_type_id'] !== (int) $reservation['accommodation_type_id'];
    if ($reservation['status'] === 'pending_confirmation' && $pricingChanged) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'Approve or cancel this booking before changing its dates or room type.']);
    }
    $nightlySubtotal = (int) $reservation['nightly_subtotal_pesos'];
    $additionalCharges = (int) $reservation['additional_charges_pesos'];
    $ecoLevy = (int) $reservation['eco_levy_pesos'];
    $total = (int) $reservation['total_pesos'];
    $rates = [];
    $transferAmount = (int) $reservation['airport_transfer_pesos'];

    if ($pricingChanged) {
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
            ':type_id' => $unit['accommodation_type_id'],
            ':check_in' => $checkInValue,
            ':check_out' => $checkOutValue,
        ]);
        $rates = $ratesStmt->fetchAll();
        if (count($rates) !== $checkIn->diff($checkOut)->days) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'Rates are not configured for every night in the edited stay.']);
        }
        $nightlySubtotal = 0;
        foreach ($rates as $rate) {
            $amount = (int) $rate['amount_pesos'];
            if ($amount < 1 || $nightlySubtotal > PHP_INT_MAX - $amount) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'The rate configuration is invalid for the edited stay.']);
            }
            $nightlySubtotal += $amount;
        }
        if ($nightlySubtotal > PHP_INT_MAX - $transferAmount) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The edited booking total is too large to process.']);
        }
        $ecoLevy = (int) round(($nightlySubtotal + $transferAmount) * 0.05);
        $additionalCharges = $transferAmount + $ecoLevy;
        if ($nightlySubtotal > PHP_INT_MAX - $additionalCharges) {
            $pdo->rollBack();
            api_json(409, ['success' => false, 'message' => 'The edited booking total is too large to process.']);
        }
        $total = $nightlySubtotal + $additionalCharges;
    }

    $pdo->prepare("
        UPDATE reservations
        SET unit_id = :unit_id,
            accommodation_type_id = :type_id,
            room_name_snapshot = :room_name,
            unit_code_snapshot = :unit_code,
            guest_first_name = :first_name,
            guest_last_name = :last_name,
            guest_email = :email,
            guest_phone = :phone,
            guest_country = :country,
            guest_date_of_birth = :date_of_birth,
            check_in = :check_in,
            check_out = :check_out,
            adult_count = :adults,
            child_count = :children,
            special_requests = :special_requests,
            nightly_subtotal_pesos = :nightly_subtotal,
            additional_charges_pesos = :additional_charges,
            eco_levy_pesos = :eco_levy,
            total_pesos = :total
        WHERE id = :id
    ")->execute([
        ':unit_id' => $unit['id'],
        ':type_id' => $unit['accommodation_type_id'],
        ':room_name' => $unit['accommodation_name'],
        ':unit_code' => $unit['unit_code'],
        ':first_name' => $firstName,
        ':last_name' => $lastName,
        ':email' => $email,
        ':phone' => $phone,
        ':country' => $country,
        ':date_of_birth' => $dateOfBirth,
        ':check_in' => $checkInValue,
        ':check_out' => $checkOutValue,
        ':adults' => $adults,
        ':children' => $children,
        ':special_requests' => $specialRequests,
        ':nightly_subtotal' => $nightlySubtotal,
        ':additional_charges' => $additionalCharges,
        ':eco_levy' => $ecoLevy,
        ':total' => $total,
        ':id' => $reservation['id'],
    ]);

    if ($pricingChanged) {
        $pdo->prepare('DELETE FROM reservation_nights WHERE reservation_id = :id')
            ->execute([':id' => $reservation['id']]);
        $nightStmt = $pdo->prepare("
            INSERT INTO reservation_nights (reservation_id, stay_date, amount_pesos)
            VALUES (:reservation_id, :stay_date, :amount)
        ");
        foreach ($rates as $rate) {
            $nightStmt->execute([
                ':reservation_id' => $reservation['id'],
                ':stay_date' => $rate['stay_date'],
                ':amount' => $rate['amount_pesos'],
            ]);
        }
        $ledgerStmt = $pdo->prepare("
            SELECT COALESCE(SUM(CASE
                WHEN entry_type = 'payment' AND status = 'verified' THEN amount_pesos
                WHEN entry_type = 'refund' AND status = 'verified' THEN -amount_pesos
                ELSE 0
            END), 0)
            FROM payments
            WHERE reservation_id = :reservation_id
        ");
        $ledgerStmt->execute([':reservation_id' => $reservation['id']]);
        $balanceDue = max(0, $total - (int) $ledgerStmt->fetchColumn());
        $pendingPaymentStmt = $pdo->prepare("
            SELECT id
            FROM payments
            WHERE reservation_id = :reservation_id
                AND entry_type = 'payment' AND status = 'pending'
            ORDER BY id DESC
            LIMIT 1
            FOR UPDATE
        ");
        $pendingPaymentStmt->execute([':reservation_id' => $reservation['id']]);
        $pendingPaymentId = $pendingPaymentStmt->fetchColumn();
        if ($pendingPaymentId !== false && $balanceDue > 0) {
            $pdo->prepare("
                UPDATE payments
                SET amount_pesos = :amount
                WHERE id = :id
            ")->execute([
                ':amount' => $balanceDue,
                ':id' => $pendingPaymentId,
            ]);
        } elseif ($pendingPaymentId !== false) {
            $pdo->prepare("
                UPDATE payments
                SET status = 'failed',
                    note = 'No balance due after reservation edit'
                WHERE id = :id
            ")->execute([
                ':id' => $pendingPaymentId,
            ]);
        }
    }

    api_audit($pdo, $admin['id'], 'reservation.edited', 'reservation', $reference, [
        'reason' => $reason,
        'guest_details_changed' =>
            $firstName !== $reservation['guest_first_name'] ||
            $lastName !== $reservation['guest_last_name'] ||
            $email !== $reservation['guest_email'] ||
            $phone !== $reservation['guest_phone'] ||
            $country !== $reservation['guest_country'] ||
            $dateOfBirth !== $reservation['guest_date_of_birth'],
        'previous_check_in' => $reservation['check_in'],
        'new_check_in' => $checkInValue,
        'previous_check_out' => $reservation['check_out'],
        'new_check_out' => $checkOutValue,
        'previous_unit_id' => (int) $reservation['unit_id'],
        'new_unit_id' => (int) $unit['id'],
        'previous_total_pesos' => (int) $reservation['total_pesos'],
        'new_total_pesos' => $total,
    ]);
    $pdo->commit();

    api_json(200, [
        'success' => true,
        'message' => 'Reservation updated. Date or room changes use current rates; any additional collection or refund must be recorded separately.',
        'total_pesos' => $total,
    ]);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Reservation Maintenance API', $exception);
}
