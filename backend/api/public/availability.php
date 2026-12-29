<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');

$checkInValue = api_query_string('check_in');
$checkOutValue = api_query_string('check_out');
$adultsValue = api_query_integer('adults');
$childrenValue = api_query_integer('children', 0);

if ($checkInValue === '' || $checkOutValue === '' || $adultsValue === null || $childrenValue === null) {
    api_json(422, [
        'success' => false,
        'message' => 'Check-in, check-out, and valid guest counts are required.',
    ]);
}

$checkIn = api_date($checkInValue, 'check_in');
$checkOut = api_date($checkOutValue, 'check_out');
$today = new DateTimeImmutable('today', new DateTimeZone('Asia/Manila'));

if ($checkIn < $today || $checkOut <= $checkIn || $adultsValue < 1 || $childrenValue < 0) {
    api_json(422, ['success' => false, 'message' => 'The stay dates or guest counts are invalid.']);
}

$nightCount = (int) $checkIn->diff($checkOut)->days;
$airportTransferFeeSetting = getenv('BOOKING_AIRPORT_TRANSFER_PESOS');
if ($airportTransferFeeSetting === false || $airportTransferFeeSetting === '') {
    $airportTransferFeeSetting = '2500';
}
$airportTransferFee = filter_var($airportTransferFeeSetting, FILTER_VALIDATE_INT);
if ($airportTransferFee === false || $airportTransferFee < 0) {
    error_log('[Public Availability API] Invalid BOOKING_AIRPORT_TRANSFER_PESOS configuration.');
    api_json(500, ['success' => false, 'message' => 'Booking pricing is not configured correctly.']);
}

try {
    $pdo = api_database();
    $publishedTypesCount = (int) $pdo->query("
        SELECT COUNT(*)
        FROM accommodation_types
        WHERE status = 'published'
    ")->fetchColumn();
    $typesStmt = $pdo->prepare("
        SELECT id, slug, name, category, description, max_guests, cover_image
        FROM accommodation_types
        WHERE status = 'published'
            AND max_guests >= :guest_count
        ORDER BY name
    ");
    $typesStmt->execute([':guest_count' => $adultsValue + $childrenValue]);

    $ratesStmt = $pdo->prepare("
        SELECT stay_date, amount_pesos
        FROM nightly_rates
        WHERE accommodation_type_id = :type_id
            AND is_active = 1
            AND stay_date >= :check_in
            AND stay_date < :check_out
        ORDER BY stay_date
    ");
    $activeUnitsStmt = $pdo->prepare("
        SELECT COUNT(*)
        FROM accommodation_units
        WHERE accommodation_type_id = :type_id AND status = 'active'
    ");
    $unitsStmt = $pdo->prepare("
        SELECT COUNT(*)
        FROM accommodation_units AS u
        WHERE u.accommodation_type_id = :type_id
            AND u.status = 'active'
            AND NOT EXISTS (
                SELECT 1
                FROM availability_blocks AS b
                WHERE b.unit_id = u.id
                    AND b.is_active = 1
                    AND b.starts_on < :check_out_block
                    AND b.ends_on > :check_in_block
            )
            AND NOT EXISTS (
                SELECT 1
                FROM reservations AS r
                WHERE r.unit_id = u.id
                    AND r.check_in < :check_out_reservation
                    AND COALESCE(r.actual_check_out, r.check_out) > :check_in_reservation
                    AND (
                        r.status IN ('pending_confirmation','confirmed','checked_in','completed')
                        OR (
                            r.status = 'pending_payment'
                            AND r.hold_expires_at > UTC_TIMESTAMP()
                        )
                    )
            )
    ");

    $results = [];
    $availabilityByAccommodation = [];
    $matchingTypes = 0;
    $typesMissingRates = 0;
    $typesWithoutActiveUnits = 0;
    $typesUnavailableForDates = 0;
    foreach ($typesStmt->fetchAll() as $type) {
        $matchingTypes++;
        $accommodation = [
            'id' => (int) $type['id'],
            'slug' => $type['slug'],
            'name' => $type['name'],
            'category' => $type['category'],
            'description' => $type['description'],
            'max_guests' => (int) $type['max_guests'],
            'cover_image' => $type['cover_image'],
        ];
        $ratesStmt->execute([
            ':type_id' => $type['id'],
            ':check_in' => $checkIn->format('Y-m-d'),
            ':check_out' => $checkOut->format('Y-m-d'),
        ]);
        $rates = $ratesStmt->fetchAll();

        if (count($rates) !== $nightCount) {
            $typesMissingRates++;
            $availabilityByAccommodation[] = [
                'accommodation' => $accommodation,
                'availability_status' => 'rates_not_configured',
                'available_units' => 0,
                'nights' => $nightCount,
                'nightly_rates' => [],
                'nightly_subtotal_pesos' => null,
            ];
            continue;
        }

        $nightlyRates = [];
        $subtotal = 0;
        foreach ($rates as $rate) {
            $amount = (int) $rate['amount_pesos'];
            $nightlyRates[] = [
                'stay_date' => $rate['stay_date'],
                'amount_pesos' => $amount,
            ];
            $subtotal += $amount;
        }

        $activeUnitsStmt->execute([':type_id' => $type['id']]);
        $activeUnits = (int) $activeUnitsStmt->fetchColumn();
        if ($activeUnits < 1) {
            $typesWithoutActiveUnits++;
            $availabilityByAccommodation[] = [
                'accommodation' => $accommodation,
                'availability_status' => 'no_active_units',
                'available_units' => 0,
                'nights' => $nightCount,
                'nightly_rates' => $nightlyRates,
                'nightly_subtotal_pesos' => $subtotal,
            ];
            continue;
        }

        $unitsStmt->execute([
            ':type_id' => $type['id'],
            ':check_out_block' => $checkOut->format('Y-m-d'),
            ':check_in_block' => $checkIn->format('Y-m-d'),
            ':check_out_reservation' => $checkOut->format('Y-m-d'),
            ':check_in_reservation' => $checkIn->format('Y-m-d'),
        ]);
        $availableUnits = (int) $unitsStmt->fetchColumn();

        if ($availableUnits < 1) {
            $typesUnavailableForDates++;
            $availabilityByAccommodation[] = [
                'accommodation' => $accommodation,
                'availability_status' => 'not_available',
                'available_units' => 0,
                'nights' => $nightCount,
                'nightly_rates' => $nightlyRates,
                'nightly_subtotal_pesos' => $subtotal,
            ];
            continue;
        }

        $availabilityByAccommodation[] = [
            'accommodation' => $accommodation,
            'availability_status' => 'available',
            'available_units' => $availableUnits,
            'nights' => $nightCount,
            'nightly_rates' => $nightlyRates,
            'nightly_subtotal_pesos' => $subtotal,
        ];
        $results[] = [
            'accommodation' => $accommodation,
            'available_units' => $availableUnits,
            'nights' => $nightCount,
            'currency' => 'PHP',
            'nightly_rates' => $nightlyRates,
            'nightly_subtotal_pesos' => $subtotal,
            'pricing_scope' => 'Nightly rates only; taxes and other additional charges are not configured.',
        ];
    }

    api_json(200, [
        'success' => true,
        'check_in' => $checkIn->format('Y-m-d'),
        'check_out' => $checkOut->format('Y-m-d'),
        'adults' => $adultsValue,
        'children' => $childrenValue,
        'availability_is_quote_only' => true,
        'availability_by_accommodation' => $availabilityByAccommodation,
        'availability_summary' => [
            'published_room_types' => $publishedTypesCount,
            'matching_room_types' => $matchingTypes,
            'missing_rate_room_types' => $typesMissingRates,
            'without_active_units' => $typesWithoutActiveUnits,
            'unavailable_for_dates' => $typesUnavailableForDates,
            'available_room_types' => count($results),
        ],
        'optional_charges' => [
            'airport_transfer_pesos' => $airportTransferFee,
            'eco_levy_percent' => 5,
        ],
        'results' => $results,
    ]);
} catch (PDOException $exception) {
    api_database_error('Public Availability API', $exception);
}
