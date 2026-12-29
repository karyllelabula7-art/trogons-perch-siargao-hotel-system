<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');
api_require_role('admin');
$today = (new DateTimeImmutable('today', new DateTimeZone('Asia/Manila')))->format('Y-m-d');

try {
    $pdo = api_database();
    $reservationStmt = $pdo->prepare("
        SELECT
            COUNT(*) AS all_reservations,
            SUM(CASE
                WHEN status IN ('pending_payment','pending_confirmation','confirmed','checked_in')
                    AND (status <> 'pending_payment' OR hold_expires_at > UTC_TIMESTAMP())
                    THEN 1 ELSE 0
            END) AS active_reservations,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_reservations,
            SUM(CASE WHEN status = 'pending_payment' AND hold_expires_at > UTC_TIMESTAMP()
                THEN 1 ELSE 0 END) AS pending_payment_reservations,
            SUM(CASE WHEN status = 'pending_confirmation' THEN 1 ELSE 0 END) AS pending_confirmation_reservations,
            SUM(CASE WHEN status IN ('confirmed','checked_in') AND check_in = :today_checkin
                THEN 1 ELSE 0 END) AS today_check_ins,
            SUM(CASE WHEN status IN ('checked_in','completed')
                AND COALESCE(actual_check_out, check_out) = :today_checkout
                THEN 1 ELSE 0 END) AS today_check_outs,
            SUM(CASE
                WHEN status IN ('pending_confirmation','confirmed','checked_in') AND check_in >= :today_confirmed
                    THEN 1
                WHEN status = 'pending_payment'
                    AND check_in >= :today_pending
                    AND hold_expires_at > UTC_TIMESTAMP()
                    THEN 1
                ELSE 0
            END) AS upcoming_reservations
        FROM reservations
    ");
    $reservationStmt->execute([
        ':today_confirmed' => $today,
        ':today_pending' => $today,
        ':today_checkin' => $today,
        ':today_checkout' => $today,
    ]);
    $counts = $reservationStmt->fetch();

    $revenueStmt = $pdo->query("
        SELECT COALESCE(SUM(
            CASE WHEN entry_type = 'payment' THEN amount_pesos ELSE -amount_pesos END
        ), 0)
        FROM payments
        WHERE status = 'verified'
    ");
    $reservationRevenue = (int) $revenueStmt->fetchColumn();
    $foodRevenueStmt = $pdo->query("
        SELECT
            COALESCE((SELECT SUM(total_pesos) FROM menu_orders WHERE payment_status = 'verified'), 0)
            - COALESCE((SELECT SUM(amount_pesos) FROM menu_order_refunds WHERE status = 'verified'), 0)
    ");
    $foodRevenue = (int) $foodRevenueStmt->fetchColumn();

    api_json(200, [
        'success' => true,
        'metrics' => [
            'all_reservations' => (int) ($counts['all_reservations'] ?? 0),
            'active_reservations' => (int) ($counts['active_reservations'] ?? 0),
            'completed_reservations' => (int) ($counts['completed_reservations'] ?? 0),
            'pending_payment_reservations' => (int) ($counts['pending_payment_reservations'] ?? 0),
            'pending_confirmation_reservations' => (int) ($counts['pending_confirmation_reservations'] ?? 0),
            'today_check_ins' => (int) ($counts['today_check_ins'] ?? 0),
            'today_check_outs' => (int) ($counts['today_check_outs'] ?? 0),
            'upcoming_reservations' => (int) ($counts['upcoming_reservations'] ?? 0),
            'net_verified_revenue_pesos' => $reservationRevenue + $foodRevenue,
        ],
        'revenue_definition' => 'Verified payment entries minus verified refunds, all time.',
        'timezone' => 'Asia/Manila',
        'generated_at_utc' => gmdate('Y-m-d\TH:i:s\Z'),
    ]);
} catch (PDOException $exception) {
    api_database_error('Admin Dashboard API', $exception);
}
