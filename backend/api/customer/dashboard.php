<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');
$user = api_require_role('guest');
$today = (new DateTimeImmutable('today', new DateTimeZone('Asia/Manila')))->format('Y-m-d');

try {
    $pdo = api_database();
    $memberSinceStmt = $pdo->prepare('SELECT DATE(created_at) FROM users WHERE id = :user_id');
    $memberSinceStmt->execute([':user_id' => $user['id']]);
    $memberSince = $memberSinceStmt->fetchColumn();

    $countsStmt = $pdo->prepare("
        SELECT
            SUM(CASE
                WHEN status IN ('pending_confirmation','confirmed','checked_in') AND check_in >= :today_upcoming
                    THEN 1
                WHEN status = 'pending_payment'
                    AND check_in >= :today_pending
                    AND hold_expires_at > UTC_TIMESTAMP()
                    THEN 1
                ELSE 0
            END) AS upcoming_stays,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_stays
        FROM reservations
        WHERE user_id = :user_id
    ");
    $countsStmt->execute([
        ':today_upcoming' => $today,
        ':today_pending' => $today,
        ':user_id' => $user['id'],
    ]);
    $counts = $countsStmt->fetch();

    $nextStmt = $pdo->prepare("
        SELECT booking_reference, room_name_snapshot, check_in, check_out, adult_count,
            child_count, total_pesos, currency, status
        FROM reservations
        WHERE user_id = :user_id
            AND check_in >= :today
            AND (
                status IN ('pending_confirmation','confirmed','checked_in')
                OR (status = 'pending_payment' AND hold_expires_at > UTC_TIMESTAMP())
            )
        ORDER BY check_in, id
        LIMIT 1
    ");
    $nextStmt->execute([':user_id' => $user['id'], ':today' => $today]);
    $nextStay = $nextStmt->fetch() ?: null;

    if ($nextStay !== null) {
        $nextStay['adult_count'] = (int) $nextStay['adult_count'];
        $nextStay['child_count'] = (int) $nextStay['child_count'];
        $nextStay['total_pesos'] = (int) $nextStay['total_pesos'];
    }

    api_json(200, [
        'success' => true,
        'member_since' => $memberSince ?: null,
        'upcoming_stays' => (int) ($counts['upcoming_stays'] ?? 0),
        'completed_stays' => (int) ($counts['completed_stays'] ?? 0),
        'next_stay' => $nextStay,
        'timezone' => 'Asia/Manila',
    ]);
} catch (PDOException $exception) {
    api_database_error('Customer Dashboard API', $exception);
}
