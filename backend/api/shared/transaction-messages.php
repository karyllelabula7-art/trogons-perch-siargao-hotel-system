<?php

function transaction_message_column(string $type): ?string
{
    return match ($type) {
        'reservation' => 'reservation_id',
        'menu_order' => 'menu_order_id',
        default => null,
    };
}

function transaction_message_find_thread(PDO $pdo, string $type, int $id, ?int $userId = null): ?array
{
    $params = [':id' => $id];
    if ($userId !== null) {
        $params[':user_id'] = $userId;
    }

    if ($type === 'reservation') {
        $ownerFilter = $userId === null ? '' : ' AND r.user_id = :user_id';
        $stmt = $pdo->prepare("
            SELECT 'reservation' AS type, r.id, r.booking_reference AS reference,
                r.room_name_snapshot AS title, r.status, r.total_pesos AS amount_pesos,
                r.user_id AS transaction_user_id, r.created_at,
                r.check_in, COALESCE(r.actual_check_out, r.check_out) AS check_out,
                r.check_out AS booked_check_out, r.actual_check_out, r.actual_check_out_time,
                r.unit_code_snapshot,
                t.cover_image AS transaction_image_url,
                CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS customer_name,
                u.profile_image_url AS customer_profile_image_url,
                COALESCE(u.email, '') AS customer_email
            FROM reservations AS r
            LEFT JOIN users AS u ON u.id = r.user_id
            LEFT JOIN accommodation_types AS t ON t.id = r.accommodation_type_id
            WHERE r.id = :id$ownerFilter
        ");
    } elseif ($type === 'menu_order') {
        $ownerFilter = $userId === null ? '' : ' AND o.user_id = :user_id';
        $stmt = $pdo->prepare("
            SELECT 'menu_order' AS type, o.id, o.order_reference AS reference,
                'Food order' AS title, o.status, o.total_pesos AS amount_pesos,
                o.user_id AS transaction_user_id, o.created_at,
                CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS customer_name,
                u.profile_image_url AS customer_profile_image_url,
                COALESCE(u.email, '') AS customer_email
            FROM menu_orders AS o
            LEFT JOIN users AS u ON u.id = o.user_id
            WHERE o.id = :id$ownerFilter
        ");
    } else {
        return null;
    }
    $stmt->execute($params);
    $thread = $stmt->fetch();
    if (!$thread) {
        return null;
    }
    foreach (['id', 'transaction_user_id', 'amount_pesos'] as $field) {
        $thread[$field] = $thread[$field] === null ? null : (int) $thread[$field];
    }
    if ($type === 'menu_order') {
        $countStmt = $pdo->prepare('
            SELECT COALESCE(SUM(quantity), 0)
            FROM menu_order_items
            WHERE menu_order_id = :id
        ');
        $countStmt->execute([':id' => $id]);
        $thread['transaction_item_count'] = (int) $countStmt->fetchColumn();

        $previewStmt = $pdo->prepare("
            SELECT i.item_name,
                (
                    SELECT c.image_key
                    FROM menu_catalog_items AS c
                    WHERE c.name = i.item_name
                        AND c.image_key IS NOT NULL
                        AND c.image_key <> ''
                    ORDER BY c.id DESC
                    LIMIT 1
                ) AS image_key
            FROM menu_order_items AS i
            WHERE i.menu_order_id = :id
            ORDER BY i.id
            LIMIT 1
        ");
        $previewStmt->execute([':id' => $id]);
        $items = $previewStmt->fetchAll();
        $preview = $items[0] ?? null;
        foreach ($items as $item) {
            if (is_string($item['image_key']) && $item['image_key'] !== '') {
                $preview = $item;
                break;
            }
        }
        $thread['transaction_item_name'] = $preview['item_name'] ?? null;
        $thread['transaction_image_key'] = $preview['image_key'] ?? null;
    }
    return $thread;
}

function transaction_message_list(PDO $pdo, string $type, int $id): array
{
    $column = transaction_message_column($type);
    if ($column === null) {
        return [];
    }
    $stmt = $pdo->prepare("
        SELECT m.id, m.sender_role, m.message, m.read_at, m.created_at,
            CASE
                WHEN m.sender_role = 'admin' THEN 'Trogon''s Perch Team'
                ELSE TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')))
            END AS sender_name,
            CASE WHEN m.sender_role = 'guest' THEN u.profile_image_url ELSE NULL END
                AS sender_profile_image_url
        FROM transaction_messages AS m
        LEFT JOIN users AS u ON u.id = m.sender_user_id
        WHERE m.$column = :transaction_id
        ORDER BY m.id DESC
        LIMIT 500
    ");
    $stmt->execute([':transaction_id' => $id]);
    $messages = array_reverse($stmt->fetchAll());
    foreach ($messages as &$message) {
        $message['id'] = (int) $message['id'];
    }
    unset($message);
    return $messages;
}

function transaction_message_threads(PDO $pdo, bool $isAdmin, ?int $userId = null): array
{
    $reservationFilter = $isAdmin
        ? "EXISTS (SELECT 1 FROM transaction_messages AS tm WHERE tm.reservation_id = r.id)"
        : 'r.user_id = :reservation_user_id';
    $orderFilter = $isAdmin
        ? "EXISTS (SELECT 1 FROM transaction_messages AS tm WHERE tm.menu_order_id = o.id)"
        : 'o.user_id = :order_user_id';
    $unreadRole = $isAdmin ? 'guest' : 'admin';
    $stmt = $pdo->prepare("
        SELECT *
        FROM (
            SELECT 'reservation' AS type, r.id, r.booking_reference AS reference,
                r.room_name_snapshot AS title, r.status, r.total_pesos AS amount_pesos,
                r.created_at AS transaction_created_at,
                (SELECT tm.message FROM transaction_messages AS tm
                    WHERE tm.reservation_id = r.id ORDER BY tm.id DESC LIMIT 1) AS latest_message,
                (SELECT tm.sender_role FROM transaction_messages AS tm
                    WHERE tm.reservation_id = r.id ORDER BY tm.id DESC LIMIT 1) AS latest_sender_role,
                (SELECT tm.created_at FROM transaction_messages AS tm
                    WHERE tm.reservation_id = r.id ORDER BY tm.id DESC LIMIT 1) AS latest_message_at,
                (SELECT COUNT(*) FROM transaction_messages AS tm
                    WHERE tm.reservation_id = r.id AND tm.sender_role = '$unreadRole'
                        AND tm.read_at IS NULL) AS unread_count,
                CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS customer_name,
                u.profile_image_url AS customer_profile_image_url
            FROM reservations AS r
            LEFT JOIN users AS u ON u.id = r.user_id
            WHERE $reservationFilter

            UNION ALL

            SELECT 'menu_order' AS type, o.id, o.order_reference AS reference,
                'Food order' AS title, o.status, o.total_pesos AS amount_pesos,
                o.created_at AS transaction_created_at,
                (SELECT tm.message FROM transaction_messages AS tm
                    WHERE tm.menu_order_id = o.id ORDER BY tm.id DESC LIMIT 1) AS latest_message,
                (SELECT tm.sender_role FROM transaction_messages AS tm
                    WHERE tm.menu_order_id = o.id ORDER BY tm.id DESC LIMIT 1) AS latest_sender_role,
                (SELECT tm.created_at FROM transaction_messages AS tm
                    WHERE tm.menu_order_id = o.id ORDER BY tm.id DESC LIMIT 1) AS latest_message_at,
                (SELECT COUNT(*) FROM transaction_messages AS tm
                    WHERE tm.menu_order_id = o.id AND tm.sender_role = '$unreadRole'
                        AND tm.read_at IS NULL) AS unread_count,
                CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS customer_name,
                u.profile_image_url AS customer_profile_image_url
            FROM menu_orders AS o
            LEFT JOIN users AS u ON u.id = o.user_id
            WHERE $orderFilter
        ) AS threads
        ORDER BY COALESCE(latest_message_at, transaction_created_at) DESC, id DESC
        LIMIT 200
    ");
    $params = $isAdmin
        ? []
        : [':reservation_user_id' => $userId, ':order_user_id' => $userId];
    $stmt->execute($params);
    return array_map(static function (array $thread): array {
        foreach (['id', 'amount_pesos', 'unread_count'] as $field) {
            $thread[$field] = $thread[$field] === null ? null : (int) $thread[$field];
        }
        return $thread;
    }, $stmt->fetchAll());
}

function transaction_message_unread_count(PDO $pdo, bool $isAdmin, ?int $userId = null): int
{
    $senderRole = $isAdmin ? 'guest' : 'admin';
    $sql = "
        SELECT COUNT(*)
        FROM transaction_messages
        WHERE sender_role = :sender_role AND read_at IS NULL
    ";
    $params = [':sender_role' => $senderRole];
    if (!$isAdmin) {
        $sql .= ' AND user_id = :user_id';
        $params[':user_id'] = $userId;
    }
    $stmt = $pdo->prepare($sql);
    $stmt->execute($params);
    return (int) $stmt->fetchColumn();
}

function transaction_message_mark_read(PDO $pdo, array $thread, string $readerRole): void
{
    $column = transaction_message_column($thread['type']);
    if ($column === null) {
        return;
    }
    $senderRole = $readerRole === 'admin' ? 'guest' : 'admin';
    $stmt = $pdo->prepare("
        UPDATE transaction_messages
        SET read_at = UTC_TIMESTAMP()
        WHERE user_id = :user_id AND $column = :transaction_id
            AND sender_role = :sender_role AND read_at IS NULL
    ");
    $stmt->execute([
        ':user_id' => $thread['transaction_user_id'],
        ':transaction_id' => $thread['id'],
        ':sender_role' => $senderRole,
    ]);
}

function transaction_message_insert(
    PDO $pdo,
    array $thread,
    int $senderUserId,
    string $senderRole,
    string $message
): int {
    $reservationId = $thread['type'] === 'reservation' ? $thread['id'] : null;
    $menuOrderId = $thread['type'] === 'menu_order' ? $thread['id'] : null;
    $stmt = $pdo->prepare("
        INSERT INTO transaction_messages (
            user_id, reservation_id, menu_order_id, sender_user_id,
            sender_role, message
        ) VALUES (
            :user_id, :reservation_id, :menu_order_id, :sender_user_id,
            :sender_role, :message
        )
    ");
    $stmt->execute([
        ':user_id' => $thread['transaction_user_id'],
        ':reservation_id' => $reservationId,
        ':menu_order_id' => $menuOrderId,
        ':sender_user_id' => $senderUserId,
        ':sender_role' => $senderRole,
        ':message' => $message,
    ]);
    return (int) $pdo->lastInsertId();
}
