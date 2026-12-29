<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PUT'], true)) {
    header('Allow: GET, PUT');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$actor = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();

if ($method === 'GET') {
    try {
        $profileStmt = $pdo->prepare('
            SELECT id, first_name, last_name, email, phone,
                profile_image_url, profile_cover_image_url, created_at
            FROM users
            WHERE id = :id AND role = "admin" AND is_active = 1
            LIMIT 1
        ');
        $profileStmt->execute([':id' => $actor['id']]);
        $profile = $profileStmt->fetch();
        if (!$profile) {
            api_json(404, ['success' => false, 'message' => 'Admin profile not found.']);
        }

        $statsStmt = $pdo->query("
            SELECT
                (SELECT COUNT(*) FROM reservations) AS reservation_count,
                (SELECT COUNT(*) FROM users WHERE role = 'guest') AS guest_count
        ");
        $stats = $statsStmt->fetch();

        $activityStmt = $pdo->prepare("
            SELECT a.action, a.entity_type, a.entity_id, a.created_at,
                CASE
                    WHEN r.id IS NOT NULL THEN CONCAT(
                        r.booking_reference, ' · ', r.guest_first_name, ' ', r.guest_last_name
                    )
                    WHEN o.id IS NOT NULL THEN CONCAT(
                        o.order_reference, ' · ', COALESCE(order_user.first_name, ''),
                        ' ', COALESCE(order_user.last_name, '')
                    )
                    WHEN i.id IS NOT NULL THEN CONCAT(i.subject, ' · ', i.name)
                    ELSE NULL
                END AS entity_display,
                JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '\$.from_status')) AS from_status,
                JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '\$.to_status')) AS to_status,
                JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '\$.amount_pesos')) AS amount_pesos
            FROM audit_log AS a
            LEFT JOIN reservations AS r
                ON a.entity_type = 'reservation'
                AND (a.entity_id = r.booking_reference OR a.entity_id = CAST(r.id AS CHAR))
            LEFT JOIN menu_orders AS o
                ON a.entity_type = 'menu_order'
                AND (a.entity_id = o.order_reference OR a.entity_id = CAST(o.id AS CHAR))
            LEFT JOIN users AS order_user ON order_user.id = o.user_id
            LEFT JOIN contact_inquiries AS i
                ON a.entity_type = 'contact_inquiry' AND a.entity_id = CAST(i.id AS CHAR)
            WHERE a.actor_user_id = :actor_id
            ORDER BY a.created_at DESC, a.id DESC
            LIMIT 5
        ");
        $activityStmt->execute([':actor_id' => $actor['id']]);

        api_json(200, [
            'success' => true,
            'profile' => [
                'id' => (int) $profile['id'],
                'first_name' => $profile['first_name'],
                'last_name' => $profile['last_name'],
                'name' => $profile['first_name'] . ' ' . $profile['last_name'],
                'email' => $profile['email'],
                'phone' => $profile['phone'] ?? '',
                'profile_image_url' => $profile['profile_image_url'] ?? null,
                'profile_cover_image_url' => $profile['profile_cover_image_url'] ?? null,
                'created_at' => $profile['created_at'],
                'member_since' => date('F Y', strtotime($profile['created_at'])),
                'account_status' => 'Active',
                'reservation_count' => (int) $stats['reservation_count'],
                'guest_count' => (int) $stats['guest_count'],
                'activities' => $activityStmt->fetchAll(),
            ],
        ]);
    } catch (PDOException $exception) {
        api_database_error('Admin Profile API', $exception);
    }
}

$data = api_request_data();
api_reject_unknown_fields($data, [
    'action', 'first_name', 'last_name', 'email', 'phone', 'current_password', 'new_password',
]);
$action = api_body_string($data, 'action');

try {
    $currentStmt = $pdo->prepare('
        SELECT id, first_name, last_name, email, phone, password_hash
        FROM users
        WHERE id = :id AND role = "admin" AND is_active = 1
        LIMIT 1
    ');
    $currentStmt->execute([':id' => $actor['id']]);
    $current = $currentStmt->fetch();
    if (!$current) {
        api_json(404, ['success' => false, 'message' => 'Admin profile not found.']);
    }

    if ($action === 'profile') {
        api_require_fields($data, ['first_name', 'last_name', 'email', 'phone']);
        $firstName = api_body_string($data, 'first_name');
        $lastName = api_body_string($data, 'last_name');
        $email = strtolower(api_body_string($data, 'email'));
        $phone = api_body_string($data, 'phone', false);

        if (mb_strlen($firstName) > 80 || mb_strlen($lastName) > 80 ||
            mb_strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL) ||
            ($phone !== null && mb_strlen($phone) > 30)) {
            api_json(422, ['success' => false, 'message' => 'Check the name, email, and phone values and try again.']);
        }

        $stmt = $pdo->prepare('
            UPDATE users
            SET first_name = :first_name, last_name = :last_name, email = :email, phone = :phone
            WHERE id = :id AND role = "admin"
        ');
        $stmt->execute([
            ':first_name' => $firstName,
            ':last_name' => $lastName,
            ':email' => $email,
            ':phone' => $phone,
            ':id' => $actor['id'],
        ]);
        api_audit($pdo, $actor['id'], 'update', 'admin_profile', (string) $actor['id'], [
            'fields' => ['first_name', 'last_name', 'email', 'phone'],
        ]);
        api_json(200, ['success' => true, 'message' => 'Admin profile updated.']);
    }

    if ($action === 'password') {
        api_require_fields($data, ['current_password', 'new_password']);
        $currentPassword = $data['current_password'];
        $newPassword = $data['new_password'];
        if (!is_string($currentPassword) || !is_string($newPassword) ||
            $currentPassword === '' || $newPassword === '') {
            api_json(422, ['success' => false, 'message' => 'Current and new passwords are required.']);
        }
        if (!password_verify($currentPassword, $current['password_hash'])) {
            api_json(422, ['success' => false, 'message' => 'Current password is incorrect.']);
        }
        if (mb_strlen($newPassword) < 12 || strlen($newPassword) > 72) {
            api_json(422, ['success' => false, 'message' => 'New password must be between 12 and 72 characters.']);
        }

        $stmt = $pdo->prepare('UPDATE users SET password_hash = :password_hash WHERE id = :id');
        $stmt->execute([
            ':password_hash' => password_hash($newPassword, PASSWORD_BCRYPT, ['cost' => 12]),
            ':id' => $actor['id'],
        ]);
        $pdo->prepare('DELETE FROM remember_tokens WHERE user_id = :user_id')
            ->execute([':user_id' => $actor['id']]);
        api_clear_remember_cookie();
        api_audit($pdo, $actor['id'], 'change_password', 'admin_profile', (string) $actor['id'], []);
        api_json(200, ['success' => true, 'message' => 'Password updated.']);
    }

    api_json(422, ['success' => false, 'message' => 'Unsupported profile action.']);
} catch (PDOException $exception) {
    if ($exception->getCode() === '23000') {
        api_json(409, ['success' => false, 'message' => 'An account already uses that email address.']);
    }
    api_database_error('Admin Profile API', $exception);
}
