<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PUT', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, PUT, PATCH, DELETE');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}
$admin = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();

$pdo = api_database();
if ($method !== 'GET') {
    $id = api_request_id();
    if ($method === 'DELETE') {
        $data = [];
    } else {
        $data = api_request_data();
    }

    try {
        if ($method === 'PUT') {
            api_reject_unknown_fields($data, ['first_name', 'last_name', 'email', 'phone']);
            api_require_fields($data, ['first_name', 'last_name', 'email', 'phone']);
            $firstName = api_body_string($data, 'first_name');
            $lastName = api_body_string($data, 'last_name');
            $email = strtolower((string) api_body_string($data, 'email'));
            $phone = api_body_string($data, 'phone', false);
            if (mb_strlen($firstName) > 80 || mb_strlen($lastName) > 80 ||
                mb_strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL) ||
                ($phone !== null && mb_strlen($phone) > 30)) {
                api_json(422, ['success' => false, 'message' => 'Check the guest name, email, and phone values.']);
            }

            $pdo->beginTransaction();
            $exists = $pdo->prepare("
                SELECT email, email_verified_at
                FROM users
                WHERE id = :id AND role = 'guest'
                FOR UPDATE
            ");
            $exists->execute([':id' => $id]);
            $current = $exists->fetch(PDO::FETCH_ASSOC);
            if (!$current) {
                $pdo->rollBack();
                api_json(404, ['success' => false, 'message' => 'Guest account not found.']);
            }
            $emailChanged = strtolower((string) $current['email']) !== $email;
            $pdo->prepare("
                UPDATE users
                SET first_name = :first_name, last_name = :last_name, email = :email,
                    email_verified_at = :email_verified_at, phone = :phone
                WHERE id = :id AND role = 'guest'
            ")->execute([
                ':first_name' => $firstName,
                ':last_name' => $lastName,
                ':email' => $email,
                ':email_verified_at' => $emailChanged ? null : $current['email_verified_at'],
                ':phone' => $phone,
                ':id' => $id,
            ]);
            if ($emailChanged) {
                $pdo->prepare('DELETE FROM remember_tokens WHERE user_id = :user_id')
                    ->execute([':user_id' => $id]);
            }
            api_audit($pdo, $admin['id'], 'update', 'guest_account', (string) $id, [
                'fields' => ['first_name', 'last_name', 'email', 'phone'],
            ]);
            $pdo->commit();
            api_json(200, [
                'success' => true,
                'message' => $emailChanged
                    ? 'Guest details updated. The guest must verify the new email before using the account.'
                    : 'Guest contact details updated. Existing reservation snapshots remain unchanged.',
            ]);
        }

        if ($method === 'PATCH') {
            api_reject_unknown_fields($data, ['is_active']);
            api_require_fields($data, ['is_active']);
            if (!is_bool($data['is_active'])) {
                api_json(422, ['success' => false, 'message' => 'is_active must be a boolean.']);
            }
            $active = $data['is_active'];
        } else {
            $active = false;
        }

        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT is_active FROM users WHERE id = :id AND role = 'guest' FOR UPDATE");
        $stmt->execute([':id' => $id]);
        $previous = $stmt->fetchColumn();
        if ($previous === false) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Guest account not found.']);
        }
        $pdo->prepare("
            UPDATE users SET is_active = :is_active
            WHERE id = :id AND role = 'guest'
        ")->execute([':is_active' => $active ? 1 : 0, ':id' => $id]);
        if (!$active) {
            $pdo->prepare('DELETE FROM remember_tokens WHERE user_id = :id')
                ->execute([':id' => $id]);
        }
        api_audit($pdo, $admin['id'], $active ? 'reactivate' : 'deactivate', 'guest_account', (string) $id, [
            'previous_status' => (bool) $previous,
            'is_active' => $active,
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'message' => $active ? 'Guest account reactivated.' : 'Guest account deactivated; reservation history is retained.',
        ]);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        if ($exception->getCode() === '23000') {
            api_json(409, ['success' => false, 'message' => 'Another account already uses that email address.']);
        }
        api_database_error('Admin Guest Update API', $exception);
    }
}

$search = api_query_string('search');
if (mb_strlen($search) > 180) {
    api_json(422, ['success' => false, 'message' => 'Search must not exceed 180 characters.']);
}

try {
    $where = '';
    $params = [];
    if ($search !== '') {
        $where = 'AND (u.first_name LIKE :first_name OR u.last_name LIKE :last_name
            OR u.email LIKE :email OR u.phone LIKE :phone)';
        $needle = '%' . $search . '%';
        $params = [
            ':first_name' => $needle,
            ':last_name' => $needle,
            ':email' => $needle,
            ':phone' => $needle,
        ];
    }

    $stmt = $pdo->prepare("
        SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.is_active, u.created_at,
            COUNT(DISTINCT r.id) AS booking_count,
            COALESCE(mo.food_order_count, 0) AS food_order_count,
            MAX(CASE WHEN r.status = 'completed'
                THEN COALESCE(r.actual_check_out, r.check_out) END) AS last_visit,
            COALESCE(SUM(p.verified_payment_total), 0)
                + COALESCE(mo.verified_food_payment_total, 0) AS verified_payment_total
        FROM users AS u
        LEFT JOIN reservations AS r
            ON r.user_id = u.id OR (r.user_id IS NULL AND LOWER(r.guest_email) = LOWER(u.email))
        LEFT JOIN (
            SELECT reservation_id, SUM(
                CASE WHEN entry_type = 'payment' THEN amount_pesos ELSE -amount_pesos END
            ) AS verified_payment_total
            FROM payments
            WHERE status = 'verified'
            GROUP BY reservation_id
        ) AS p ON p.reservation_id = r.id
        LEFT JOIN (
            SELECT o.user_id,
                COUNT(*) AS food_order_count,
                SUM(CASE WHEN o.payment_status = 'verified'
                    THEN o.total_pesos - COALESCE(r.refunded_pesos, 0) ELSE 0 END)
                    AS verified_food_payment_total
            FROM menu_orders AS o
            LEFT JOIN (
                SELECT menu_order_id, SUM(amount_pesos) AS refunded_pesos
                FROM menu_order_refunds
                WHERE status = 'verified'
                GROUP BY menu_order_id
            ) AS r ON r.menu_order_id = o.id
            GROUP BY o.user_id
        ) AS mo ON mo.user_id = u.id
        WHERE u.role = 'guest' $where
        GROUP BY u.id, mo.food_order_count, mo.verified_food_payment_total
        ORDER BY u.created_at DESC, u.id DESC
    ");
    $stmt->execute($params);
    $guests = array_map(static function (array $guest): array {
        foreach (['id', 'booking_count', 'food_order_count', 'verified_payment_total'] as $field) {
            $guest[$field] = (int) $guest[$field];
        }
        $guest['is_active'] = (bool) $guest['is_active'];
        return $guest;
    }, $stmt->fetchAll());

    $summary = $pdo->query("
        SELECT COUNT(*) AS total_guests,
            SUM(CASE WHEN booking_count > 1 THEN 1 ELSE 0 END) AS returning_guests,
            COALESCE(AVG(NULLIF(average_nights, 0)), 0) AS average_nights
        FROM (
            SELECT u.id,
                COUNT(DISTINCT CASE WHEN r.status = 'completed' THEN r.id END) AS booking_count,
                AVG(CASE WHEN r.status = 'completed'
                    THEN DATEDIFF(COALESCE(r.actual_check_out, r.check_out), r.check_in) END) AS average_nights
            FROM users AS u
            LEFT JOIN reservations AS r
                ON r.user_id = u.id OR (r.user_id IS NULL AND LOWER(r.guest_email) = LOWER(u.email))
            WHERE u.role = 'guest' AND u.is_active = 1
            GROUP BY u.id
        ) AS guest_stats
    ")->fetch();

    api_json(200, [
        'success' => true,
        'guests' => $guests,
        'summary' => [
            'total_guests' => (int) $summary['total_guests'],
            'returning_guests' => (int) $summary['returning_guests'],
            'average_nights' => round((float) $summary['average_nights'], 1),
        ],
    ]);
} catch (PDOException $exception) {
    api_database_error('Admin Guests API', $exception);
}
