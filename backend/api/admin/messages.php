<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/transaction-messages.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PATCH'], true)) {
    header('Allow: GET, POST, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}
$admin = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();

if ($method === 'GET') {
    try {
        $pdo = api_database();
        $unreadCount = transaction_message_unread_count($pdo, true);
        if (api_query_string('summary') === '1') {
            api_json(200, ['success' => true, 'unread_count' => $unreadCount]);
        }

        $threads = transaction_message_threads($pdo, true);
        $type = api_query_string('type');
        $id = api_query_integer('id');
        if ($type === '' && $id === null) {
            api_json(200, [
                'success' => true,
                'threads' => $threads,
                'unread_count' => $unreadCount,
            ]);
        }
        if (!in_array($type, ['reservation', 'menu_order'], true) || $id === null || $id < 1) {
            api_json(422, ['success' => false, 'message' => 'Choose a valid booking or order conversation.']);
        }
        $thread = transaction_message_find_thread($pdo, $type, $id);
        if ($thread === null) {
            api_json(404, ['success' => false, 'message' => 'The booking or order was not found.']);
        }
        $hasGuestMessage = $pdo->prepare("
            SELECT EXISTS (
                SELECT 1 FROM transaction_messages
                WHERE " . transaction_message_column($type) . " = :transaction_id
                    AND sender_role = 'guest'
            )
        ");
        $hasGuestMessage->execute([':transaction_id' => $id]);
        if (!(bool) $hasGuestMessage->fetchColumn()) {
            api_json(404, ['success' => false, 'message' => 'No guest conversation exists for this transaction yet.']);
        }
        api_json(200, [
            'success' => true,
            'threads' => $threads,
            'thread' => $thread,
            'messages' => transaction_message_list($pdo, $type, $id),
            'unread_count' => $unreadCount,
        ]);
    } catch (PDOException $exception) {
        api_database_error('Admin Transaction Messages API', $exception);
    }
}

$data = api_request_data();
if ($method === 'PATCH') {
    api_reject_unknown_fields($data, ['type', 'id', 'action']);
    api_require_fields($data, ['type', 'id', 'action']);
    if (!is_string($data['type']) || !in_array($data['type'], ['reservation', 'menu_order'], true) ||
        !is_int($data['id']) || $data['id'] < 1 || $data['action'] !== 'mark_read') {
        api_json(422, ['success' => false, 'message' => 'A valid conversation and read action are required.']);
    }
    try {
        $pdo = api_database();
        $thread = transaction_message_find_thread($pdo, $data['type'], $data['id']);
        if ($thread === null) {
            api_json(404, ['success' => false, 'message' => 'The booking or order was not found.']);
        }
        transaction_message_mark_read($pdo, $thread, 'admin');
        api_json(200, [
            'success' => true,
            'unread_count' => transaction_message_unread_count($pdo, true),
        ]);
    } catch (PDOException $exception) {
        api_database_error('Admin Transaction Message Read API', $exception);
    }
}

api_reject_unknown_fields($data, ['type', 'id', 'message']);
api_require_fields($data, ['type', 'id', 'message']);
if (!is_string($data['type']) || !in_array($data['type'], ['reservation', 'menu_order'], true) ||
    !is_int($data['id']) || $data['id'] < 1 || !is_string($data['message'])) {
    api_json(422, ['success' => false, 'message' => 'A valid transaction and reply are required.']);
}
$message = trim($data['message']);
if ($message === '' || mb_strlen($message) > 2000) {
    api_json(422, ['success' => false, 'message' => 'Messages must contain 1 to 2,000 characters.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $thread = transaction_message_find_thread($pdo, $data['type'], $data['id']);
    if ($thread === null) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'The booking or order was not found.']);
    }
    $column = transaction_message_column($data['type']);
    $hasGuestMessage = $pdo->prepare("
        SELECT EXISTS (
            SELECT 1 FROM transaction_messages
            WHERE $column = :transaction_id AND sender_role = 'guest'
        )
    ");
    $hasGuestMessage->execute([':transaction_id' => $data['id']]);
    if (!(bool) $hasGuestMessage->fetchColumn()) {
        $pdo->rollBack();
        api_json(409, ['success' => false, 'message' => 'A guest must start the transaction conversation before staff can reply.']);
    }
    $messageId = transaction_message_insert($pdo, $thread, $admin['id'], 'admin', $message);
    api_audit($pdo, $admin['id'], 'transaction_message.replied', $data['type'], $thread['reference'], [
        'message_id' => $messageId,
        'sender_role' => 'admin',
    ]);
    $pdo->commit();
    api_json(201, ['success' => true, 'message' => 'Your reply was sent to the guest.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Transaction Message Reply API', $exception);
}
