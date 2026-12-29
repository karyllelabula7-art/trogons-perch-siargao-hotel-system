<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');
api_require_role('admin');

$reportingTimeZone = new DateTimeZone('Asia/Manila');

try {
    $pdo = api_database();
    $pdo->exec("SET time_zone = '+08:00'");

    $periodEndDate = new DateTimeImmutable('tomorrow', $reportingTimeZone);
    $firstTransactionStmt = $pdo->query("
        SELECT MIN(created_at) FROM (
            SELECT created_at FROM reservations
            UNION ALL
            SELECT created_at FROM menu_orders
        ) AS all_transactions
    ");
    $firstTransactionDate = $firstTransactionStmt->fetchColumn();
    $periodStartDate = $firstTransactionDate
        ? (new DateTimeImmutable($firstTransactionDate, $reportingTimeZone))->modify('first day of this month')
        : (new DateTimeImmutable('first day of this month', $reportingTimeZone));
    $periodStart = $periodStartDate->format('Y-m-01');
    $periodEnd = $periodEndDate->format('Y-m-d');

    $roomSummaryStmt = $pdo->prepare("
        SELECT
            COUNT(*) AS reservation_count,
            COALESCE(SUM(CASE WHEN status IN (
                'pending_payment', 'pending_confirmation', 'confirmed', 'checked_in'
            ) THEN 1 ELSE 0 END), 0) AS active_count,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count,
            COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count,
            COALESCE(SUM(total_pesos), 0) AS booked_value_pesos,
            COALESCE(SUM((
                SELECT SUM(CASE WHEN entry_type = 'payment'
                    THEN amount_pesos ELSE -amount_pesos END)
                FROM payments AS p
                WHERE p.reservation_id = r.id AND p.status = 'verified'
            )), 0) AS net_paid_pesos
        FROM reservations AS r
        WHERE created_at >= :start AND created_at < :end
    ");
    $roomSummaryStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);
    $roomSummary = $roomSummaryStmt->fetch();

    $foodSummaryStmt = $pdo->prepare("
        SELECT
            COUNT(*) AS order_count,
            COALESCE(SUM(CASE WHEN status IN (
                'pending_payment', 'paid', 'pending_confirmation',
                'confirmed', 'preparing', 'ready'
            ) THEN 1 ELSE 0 END), 0) AS active_count,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_count,
            COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_count,
            COALESCE(SUM(COALESCE(total_pesos, 0)), 0) AS order_value_pesos,
            COALESCE(SUM(CASE WHEN payment_status = 'verified'
                THEN COALESCE(total_pesos, 0) ELSE 0 END), 0)
                - COALESCE(SUM((
                    SELECT SUM(amount_pesos)
                    FROM menu_order_refunds AS mr
                    WHERE mr.menu_order_id = o.id AND mr.status = 'verified'
                )), 0) AS net_paid_pesos
        FROM menu_orders AS o
        WHERE created_at >= :start AND created_at < :end
    ");
    $foodSummaryStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);
    $foodSummary = $foodSummaryStmt->fetch();

    $monthlyByKey = [];
    for ($month = $periodStartDate; $month < $periodEndDate; $month = $month->modify('+1 month')) {
        $key = $month->format('Y-m-01');
        $monthlyByKey[$key] = [
            'month' => $key,
            'label' => $month->format('M Y'),
            'room_reservations' => 0,
            'room_revenue_pesos' => 0,
            'food_orders' => 0,
            'food_revenue_pesos' => 0,
        ];
    }

    $monthlyRoomsStmt = $pdo->prepare("
        SELECT DATE_FORMAT(created_at, '%Y-%m-01') AS month,
            COUNT(*) AS reservation_count,
            COALESCE(SUM((
                SELECT SUM(CASE WHEN entry_type = 'payment'
                    THEN amount_pesos ELSE -amount_pesos END)
                FROM payments AS p
                WHERE p.reservation_id = r.id AND p.status = 'verified'
            )), 0) AS net_paid_pesos
        FROM reservations AS r
        WHERE created_at >= :start AND created_at < :end
        GROUP BY DATE_FORMAT(created_at, '%Y-%m-01')
    ");
    $monthlyRoomsStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);
    foreach ($monthlyRoomsStmt->fetchAll() as $row) {
        if (isset($monthlyByKey[$row['month']])) {
            $monthlyByKey[$row['month']]['room_reservations'] = (int) $row['reservation_count'];
            $monthlyByKey[$row['month']]['room_revenue_pesos'] = (int) $row['net_paid_pesos'];
        }
    }

    $monthlyFoodStmt = $pdo->prepare("
        SELECT DATE_FORMAT(created_at, '%Y-%m-01') AS month,
            COUNT(*) AS order_count,
            COALESCE(SUM(CASE WHEN payment_status = 'verified'
                THEN COALESCE(total_pesos, 0) ELSE 0 END), 0)
                - COALESCE(SUM((
                    SELECT SUM(amount_pesos)
                    FROM menu_order_refunds AS mr
                    WHERE mr.menu_order_id = o.id AND mr.status = 'verified'
                )), 0) AS net_paid_pesos
        FROM menu_orders AS o
        WHERE created_at >= :start AND created_at < :end
        GROUP BY DATE_FORMAT(created_at, '%Y-%m-01')
    ");
    $monthlyFoodStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);
    foreach ($monthlyFoodStmt->fetchAll() as $row) {
        if (isset($monthlyByKey[$row['month']])) {
            $monthlyByKey[$row['month']]['food_orders'] = (int) $row['order_count'];
            $monthlyByKey[$row['month']]['food_revenue_pesos'] = (int) $row['net_paid_pesos'];
        }
    }

    $roomStatusStmt = $pdo->prepare("
        SELECT status, COUNT(*) AS total
        FROM reservations
        WHERE created_at >= :start AND created_at < :end
        GROUP BY status
    ");
    $roomStatusStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);

    $foodStatusStmt = $pdo->prepare("
        SELECT status, COUNT(*) AS total
        FROM menu_orders
        WHERE created_at >= :start AND created_at < :end
        GROUP BY status
    ");
    $foodStatusStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);

    $popularRoomsStmt = $pdo->prepare("
        SELECT room_name_snapshot AS name,
            COUNT(*) AS booking_count,
            COALESCE(SUM(total_pesos), 0) AS booked_value_pesos
        FROM reservations
        WHERE created_at >= :start AND created_at < :end
        GROUP BY room_name_snapshot
        ORDER BY booking_count DESC, booked_value_pesos DESC, name
        LIMIT 8
    ");
    $popularRoomsStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);

    $popularFoodsStmt = $pdo->prepare("
        SELECT i.item_name AS name, i.category,
            COUNT(DISTINCT i.menu_order_id) AS order_count,
            COALESCE(SUM(i.quantity), 0) AS quantity
        FROM menu_order_items AS i
        INNER JOIN menu_orders AS o ON o.id = i.menu_order_id
        WHERE o.created_at >= :start AND o.created_at < :end
        GROUP BY i.item_name, i.category
        ORDER BY quantity DESC, order_count DESC, name
        LIMIT 8
    ");
    $popularFoodsStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);

    $recentReservationsStmt = $pdo->prepare("
        SELECT r.booking_reference, r.guest_first_name, r.guest_last_name,
            r.room_name_snapshot, r.unit_code_snapshot, r.check_in, r.check_out,
            r.adult_count, r.child_count, r.total_pesos, r.status, r.created_at,
            COALESCE((
                SELECT SUM(CASE WHEN entry_type = 'payment'
                    THEN amount_pesos ELSE -amount_pesos END)
                FROM payments AS p
                WHERE p.reservation_id = r.id AND p.status = 'verified'
            ), 0) AS net_paid_pesos
        FROM reservations AS r
        WHERE r.created_at >= :start AND r.created_at < :end
        ORDER BY r.created_at DESC, r.id DESC
    ");
    $recentReservationsStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);

    $recentOrdersStmt = $pdo->prepare("
        SELECT o.order_reference, o.status, o.payment_status, o.total_pesos,
            o.created_at, CONCAT(u.first_name, ' ', u.last_name) AS customer_name,
            r.booking_reference AS reservation_reference,
            r.room_name_snapshot AS reservation_room_name,
            r.unit_code_snapshot AS reservation_unit_code,
            COALESCE((
                SELECT GROUP_CONCAT(
                    CONCAT(i.quantity, ' × ', i.item_name)
                    ORDER BY i.id SEPARATOR ', '
                )
                FROM menu_order_items AS i
                WHERE i.menu_order_id = o.id
            ), '') AS items
        FROM menu_orders AS o
        LEFT JOIN users AS u ON u.id = o.user_id
        LEFT JOIN reservations AS r ON r.id = o.reservation_id
        WHERE o.created_at >= :start AND o.created_at < :end
        ORDER BY o.created_at DESC, o.id DESC
    ");
    $recentOrdersStmt->execute([':start' => $periodStart, ':end' => $periodEnd]);

    $roomRevenue = (int) $roomSummary['net_paid_pesos'];
    $foodRevenue = (int) $foodSummary['net_paid_pesos'];

    api_json(200, [
        'success' => true,
        'period' => [
            'scope' => 'all_time',
            'from' => $periodStart,
            'to_exclusive' => $periodEnd,
        ],
        'summary' => [
            'room_reservations' => (int) $roomSummary['reservation_count'],
            'room_active' => (int) $roomSummary['active_count'],
            'room_completed' => (int) $roomSummary['completed_count'],
            'room_cancelled' => (int) $roomSummary['cancelled_count'],
            'room_booked_value_pesos' => (int) $roomSummary['booked_value_pesos'],
            'room_revenue_pesos' => $roomRevenue,
            'food_orders' => (int) $foodSummary['order_count'],
            'food_active' => (int) $foodSummary['active_count'],
            'food_completed' => (int) $foodSummary['completed_count'],
            'food_cancelled' => (int) $foodSummary['cancelled_count'],
            'food_order_value_pesos' => (int) $foodSummary['order_value_pesos'],
            'food_revenue_pesos' => $foodRevenue,
            'overall_revenue_pesos' => $roomRevenue + $foodRevenue,
        ],
        'monthly' => array_values($monthlyByKey),
        'room_statuses' => array_map(static function (array $row): array {
            return ['status' => $row['status'], 'count' => (int) $row['total']];
        }, $roomStatusStmt->fetchAll()),
        'food_statuses' => array_map(static function (array $row): array {
            return ['status' => $row['status'], 'count' => (int) $row['total']];
        }, $foodStatusStmt->fetchAll()),
        'popular_rooms' => array_map(static function (array $row): array {
            return [
                'name' => $row['name'],
                'booking_count' => (int) $row['booking_count'],
                'booked_value_pesos' => (int) $row['booked_value_pesos'],
            ];
        }, $popularRoomsStmt->fetchAll()),
        'popular_foods' => array_map(static function (array $row): array {
            return [
                'name' => $row['name'],
                'category' => $row['category'],
                'order_count' => (int) $row['order_count'],
                'quantity' => (int) $row['quantity'],
            ];
        }, $popularFoodsStmt->fetchAll()),
        'reservations' => array_map(static function (array $row): array {
            foreach (['adult_count', 'child_count', 'total_pesos', 'net_paid_pesos'] as $field) {
                $row[$field] = (int) $row[$field];
            }
            return $row;
        }, $recentReservationsStmt->fetchAll()),
        'food_orders' => array_map(static function (array $row): array {
            $row['total_pesos'] = (int) $row['total_pesos'];
            return $row;
        }, $recentOrdersStmt->fetchAll()),
        'revenue_definition' => 'Verified room payments minus verified room refunds, plus verified food totals minus verified food refunds.',
        'timezone' => 'Asia/Manila',
        'generated_at_utc' => gmdate('Y-m-d\TH:i:s\Z'),
    ]);
} catch (PDOException $exception) {
    api_database_error('Admin Booking Reports API', $exception);
}
