<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('GET');
$user = api_require_role('guest');
$page = api_query_integer('page', 1);
$pageSize = api_query_integer('page_size', 20);
$filter = api_query_string('filter');

if ($page === null || $page < 1 || $pageSize === null || $pageSize < 1 || $pageSize > 100 ||
    !in_array($filter, ['', 'upcoming', 'completed', 'cancelled'], true)) {
    api_json(422, ['success' => false, 'message' => 'Invalid page, page_size, or reservation filter.']);
}

$offset = ($page - 1) * $pageSize;

try {
    $pdo = api_database();
    $today = (new DateTimeImmutable('today', new DateTimeZone('Asia/Manila')))->format('Y-m-d');
    $countsStmt = $pdo->prepare("
        SELECT
            COUNT(*) AS all_count,
            SUM(CASE
                WHEN (status IN ('pending_confirmation','confirmed','checked_in') AND check_in >= :today_upcoming)
                    OR (status = 'pending_payment'
                        AND check_in >= :today_pending
                        AND hold_expires_at > UTC_TIMESTAMP())
                    THEN 1 ELSE 0
            END) AS upcoming_count,
            SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
            SUM(CASE WHEN status IN ('cancelled','expired') THEN 1 ELSE 0 END) AS cancelled_count
        FROM reservations
        WHERE user_id = :user_id
    ");
    $countsStmt->execute([
        ':user_id' => $user['id'],
        ':today_upcoming' => $today,
        ':today_pending' => $today,
    ]);
    $statusCounts = $countsStmt->fetch();

    $conditions = ['user_id = :user_id'];
    if ($filter === 'upcoming') {
        $conditions[] = "((status IN ('pending_confirmation','confirmed','checked_in') AND check_in >= :today_filter)
            OR (status = 'pending_payment' AND check_in >= :today_pending_filter
                AND hold_expires_at > UTC_TIMESTAMP()))";
    } elseif ($filter === 'completed') {
        $conditions[] = "status = 'completed'";
    } elseif ($filter === 'cancelled') {
        $conditions[] = "status IN ('cancelled','expired')";
    }
    $where = implode(' AND ', $conditions);
    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM reservations WHERE $where");
    $countStmt->bindValue(':user_id', $user['id'], PDO::PARAM_INT);
    if ($filter === 'upcoming') {
        $countStmt->bindValue(':today_filter', $today);
        $countStmt->bindValue(':today_pending_filter', $today);
    }
    $countStmt->execute();
    $total = (int) $countStmt->fetchColumn();

    $stmt = $pdo->prepare("
        SELECT booking_reference, room_name_snapshot, unit_code_snapshot, check_in,
            COALESCE(actual_check_out, check_out) AS check_out,
            check_out AS booked_check_out, actual_check_out, actual_check_out_time,
            adult_count, child_count, currency, total_pesos, status, created_at
        FROM reservations
        WHERE $where
        ORDER BY created_at DESC, id DESC
        LIMIT :limit OFFSET :offset
    ");
    $stmt->bindValue(':user_id', $user['id'], PDO::PARAM_INT);
    if ($filter === 'upcoming') {
        $stmt->bindValue(':today_filter', $today);
        $stmt->bindValue(':today_pending_filter', $today);
    }
    $stmt->bindValue(':limit', $pageSize, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();

    $reservations = array_map(static function (array $row): array {
        $row['adult_count'] = (int) $row['adult_count'];
        $row['child_count'] = (int) $row['child_count'];
        $row['total_pesos'] = (int) $row['total_pesos'];
        return $row;
    }, $stmt->fetchAll());

    $response = [
        'success' => true,
        'reservations' => $reservations,
        'pagination' => [
            'page' => $page,
            'page_size' => $pageSize,
            'total' => $total,
            'pages' => (int) ceil($total / $pageSize),
        ],
        'status_counts' => [
            'all' => (int) ($statusCounts['all_count'] ?? 0),
            'upcoming' => (int) ($statusCounts['upcoming_count'] ?? 0),
            'completed' => (int) ($statusCounts['completed_count'] ?? 0),
            'cancelled' => (int) ($statusCounts['cancelled_count'] ?? 0),
        ],
    ];
    if (api_query_string('include_status_snapshot') === '1') {
        $snapshotStmt = $pdo->prepare("
            SELECT booking_reference, status
            FROM reservations
            WHERE user_id = :user_id
            ORDER BY id DESC
        ");
        $snapshotStmt->execute([':user_id' => $user['id']]);
        $response['user_id'] = (int) $user['id'];
        $response['status_snapshot'] = $snapshotStmt->fetchAll(PDO::FETCH_ASSOC);
    }

    api_json(200, $response);
} catch (PDOException $exception) {
    api_database_error('Customer Reservations API', $exception);
}
