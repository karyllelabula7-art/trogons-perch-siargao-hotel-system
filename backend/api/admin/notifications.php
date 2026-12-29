<?php

require_once __DIR__ . '/../shared/system-settings.php';

api_require_method('GET');
api_require_role('admin');

try {
    $pdo = api_database();
    $settings = api_load_system_settings($pdo);
    $stmt = $pdo->query("
        SELECT event_type, title, description, created_at,
            target_type, reference, transaction_type, transaction_id
        FROM (
            SELECT 'reservation' AS event_type,
                CASE
                    WHEN h.from_status IS NULL THEN 'New booking received'
                    WHEN h.reason = 'PayMongo payment verified' THEN 'Booking paid and confirmed'
                    WHEN h.reason = 'PayMongo payment verified; awaiting admin confirmation'
                        THEN 'Booking paid · admin confirmation needed'
                    WHEN h.reason = 'Xendit payment verified; awaiting admin confirmation'
                        THEN 'Booking paid · admin confirmation needed'
                    WHEN h.reason = 'Guest selected pay at property' THEN 'New cash-at-property booking'
                    ELSE CONCAT('Booking ', h.to_status)
                END AS title,
                CONCAT(r.booking_reference, ' · ', r.guest_first_name, ' ', r.guest_last_name,
                    ' · ', r.room_name_snapshot, ' · ', REPLACE(h.to_status, '_', ' '),
                    ' · PHP ', r.total_pesos,
                    CASE WHEN h.reason IS NULL OR h.reason = '' THEN ''
                        ELSE CONCAT(' · ', h.reason) END) AS description,
                h.created_at,
                'reservation' AS target_type,
                r.booking_reference AS reference,
                'reservation' AS transaction_type,
                r.id AS transaction_id
            FROM reservation_status_history AS h
            JOIN reservations AS r ON r.id = h.reservation_id
            WHERE h.from_status IS NULL OR h.to_status IN ('pending_confirmation','confirmed','cancelled')
            UNION ALL
            SELECT 'food_order' AS event_type,
                CASE
                    WHEN o.payment_method = 'cash_on_delivery' THEN 'Food order submitted · cash on delivery'
                    WHEN o.payment_status = 'verified' THEN 'Food order submitted · paid online'
                    ELSE 'Food order submitted · payment pending'
                END AS title,
                CONCAT(o.order_reference, ' · ', COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''),
                    ' · ', REPLACE(o.status, '_', ' '),
                    ' · ', REPLACE(COALESCE(o.payment_status, 'pending'), '_', ' '),
                    ' · PHP ', o.total_pesos) AS description,
                o.created_at,
                'menu_order' AS target_type,
                o.order_reference AS reference,
                'menu_order' AS transaction_type,
                o.id AS transaction_id
            FROM menu_orders AS o
            JOIN users AS u ON u.id = o.user_id
            UNION ALL
            SELECT 'food_order_payment' AS event_type,
                CASE
                    WHEN o.payment_method = 'cash_on_delivery' THEN 'Cash payment recorded for food order'
                    ELSE 'Food order payment verified · review order'
                END AS title,
                CONCAT(o.order_reference, ' · ', COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''),
                    ' · PHP ', o.total_pesos) AS description,
                o.paid_at AS created_at,
                'menu_order' AS target_type,
                o.order_reference AS reference,
                'menu_order' AS transaction_type,
                o.id AS transaction_id
            FROM menu_orders AS o
            JOIN users AS u ON u.id = o.user_id
            WHERE o.payment_status = 'verified' AND o.paid_at IS NOT NULL
            UNION ALL
            SELECT 'message' AS event_type,
                'New guest transaction message' AS title,
                CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''),
                    ' · ', COALESCE(r.booking_reference, o.order_reference),
                    ' · ', LEFT(m.message, 140)) AS description,
                m.created_at,
                'transaction_message' AS target_type,
                COALESCE(r.booking_reference, o.order_reference) AS reference,
                CASE WHEN m.reservation_id IS NOT NULL THEN 'reservation'
                    ELSE 'menu_order' END AS transaction_type,
                COALESCE(r.id, o.id) AS transaction_id
            FROM transaction_messages AS m
            JOIN users AS u ON u.id = m.user_id
            LEFT JOIN reservations AS r ON r.id = m.reservation_id
            LEFT JOIN menu_orders AS o ON o.id = m.menu_order_id
            WHERE m.sender_role = 'guest' AND m.read_at IS NULL
            UNION ALL
            SELECT 'inquiry' AS event_type,
                CONCAT('Contact inquiry ', REPLACE(i.status, '_', ' ')) AS title,
                CONCAT(i.subject, ' · ', i.name, ' · ', i.email) AS description,
                i.created_at,
                'inquiry' AS target_type,
                CAST(i.id AS CHAR) AS reference,
                NULL AS transaction_type,
                NULL AS transaction_id
            FROM contact_inquiries AS i
            UNION ALL
            SELECT 'admin_activity' AS event_type,
                CASE a.action
                    WHEN 'reservation.status_changed' THEN 'Reservation status updated'
                    WHEN 'reservation.payment_collected' THEN 'Reservation payment collected'
                    WHEN 'reservation.refund_recorded' THEN 'Reservation refund recorded'
                    WHEN 'reservation.refund_status_changed' THEN 'Reservation refund status updated'
                    WHEN 'menu_order.status_changed' THEN 'Food order status updated'
                    WHEN 'menu_order.refund_recorded' THEN 'Food order refund recorded'
                    WHEN 'menu_order.refund_status_changed' THEN 'Food order refund status updated'
                    WHEN 'contact_inquiry.status_changed' THEN 'Contact inquiry status updated'
                    ELSE 'Transaction updated'
                END AS title,
                CONCAT(
                    COALESCE(
                        o.order_reference,
                        r.booking_reference,
                        i.subject,
                        CASE a.entity_type
                            WHEN 'reservation' THEN CONCAT('Reservation ', a.entity_id)
                            WHEN 'menu_order' THEN CONCAT('Food order ', a.entity_id)
                            WHEN 'contact_inquiry' THEN CONCAT('Inquiry ', a.entity_id)
                            ELSE 'Transaction'
                        END
                    ),
                    CASE
                        WHEN r.id IS NOT NULL THEN CONCAT(' · ', r.guest_first_name, ' ', r.guest_last_name)
                        WHEN i.id IS NOT NULL THEN CONCAT(' · ', i.name)
                        ELSE ''
                    END,
                    CASE
                        WHEN JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.from_status')) IS NOT NULL
                            AND JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.to_status')) IS NOT NULL
                            THEN CONCAT(' · ', REPLACE(JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.from_status')), '_', ' '),
                                ' → ', REPLACE(JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.to_status')), '_', ' '))
                        WHEN JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.amount_pesos')) IS NOT NULL
                            THEN CONCAT(' · PHP ', JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.amount_pesos')))
                        ELSE ''
                    END
                ) AS description,
                a.created_at,
                CASE
                    WHEN r.id IS NOT NULL THEN 'reservation'
                    WHEN o.id IS NOT NULL THEN 'menu_order'
                    WHEN i.id IS NOT NULL THEN 'inquiry'
                END AS target_type,
                CASE
                    WHEN r.id IS NOT NULL THEN r.booking_reference
                    WHEN o.id IS NOT NULL THEN o.order_reference
                    WHEN i.id IS NOT NULL THEN CAST(i.id AS CHAR)
                    ELSE a.entity_id
                END AS reference,
                CASE
                    WHEN r.id IS NOT NULL THEN 'reservation'
                    WHEN o.id IS NOT NULL THEN 'menu_order'
                END AS transaction_type,
                COALESCE(r.id, o.id) AS transaction_id
            FROM audit_log AS a
            JOIN users AS admin_user ON admin_user.id = a.actor_user_id AND admin_user.role = 'admin'
            LEFT JOIN reservations AS r
                ON a.entity_type = 'reservation'
                AND (a.entity_id = r.booking_reference OR a.entity_id = CAST(r.id AS CHAR))
            LEFT JOIN menu_orders AS o
                ON a.entity_type = 'menu_order'
                AND (a.entity_id = o.order_reference OR a.entity_id = CAST(o.id AS CHAR))
            LEFT JOIN contact_inquiries AS i
                ON a.entity_type = 'contact_inquiry' AND a.entity_id = CAST(i.id AS CHAR)
            WHERE a.action IN (
                'reservation.status_changed',
                'reservation.payment_collected',
                'reservation.refund_recorded',
                'reservation.refund_status_changed',
                'menu_order.status_changed',
                'menu_order.refund_recorded',
                'menu_order.refund_status_changed',
                'contact_inquiry.status_changed'
            )
            AND NOT (
                a.action = 'reservation.status_changed'
                AND JSON_UNQUOTE(JSON_EXTRACT(a.details_json, '$.to_status')) IN ('confirmed', 'cancelled')
            )
        ) AS events
        ORDER BY created_at DESC
        LIMIT 50
    ");
    $notifications = array_values(array_filter(
        $stmt->fetchAll(PDO::FETCH_ASSOC),
        static function (array $item) use ($settings): bool {
            $eventType = $item['event_type'];
            $targetType = $item['target_type'] ?? null;
            if ($eventType === 'reservation' ||
                ($eventType === 'admin_activity' && $targetType === 'reservation')) {
                return $settings['notify_reservations'];
            }
            if (in_array($eventType, ['food_order', 'food_order_payment'], true) ||
                ($eventType === 'admin_activity' && $targetType === 'menu_order')) {
                return $settings['notify_food_orders'];
            }
            if ($eventType === 'message') {
                return $settings['notify_guest_messages'];
            }
            if ($eventType === 'inquiry' ||
                ($eventType === 'admin_activity' && $targetType === 'inquiry')) {
                return $settings['notify_contact_inquiries'];
            }
            return true;
        }
    ));
    api_json(200, ['success' => true, 'notifications' => $notifications]);
} catch (PDOException $exception) {
    api_database_error('Admin Notifications API', $exception);
}
