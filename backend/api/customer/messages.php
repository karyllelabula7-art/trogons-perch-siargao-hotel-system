<?php

require_once __DIR__ . '/../shared/http.php';
require_once __DIR__ . '/../shared/transaction-messages.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PATCH'], true)) {
    header('Allow: GET, POST, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}
$user = api_require_role('guest');

if ($method === 'GET') {
    try {
        $pdo = api_database();
        $unreadCount = transaction_message_unread_count($pdo, false, $user['id']);
        if (api_query_string('summary') === '1') {
            api_json(200, ['success' => true, 'unread_count' => $unreadCount]);
        }

        $threads = transaction_message_threads($pdo, false, $user['id']);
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
        $thread = transaction_message_find_thread($pdo, $type, $id, $user['id']);
        if ($thread === null) {
            api_json(404, ['success' => false, 'message' => 'That booking or order is not linked to your account.']);
        }
        api_json(200, [
            'success' => true,
            'threads' => $threads,
            'thread' => $thread,
            'messages' => transaction_message_list($pdo, $type, $id),
            'unread_count' => $unreadCount,
        ]);
    } catch (PDOException $exception) {
        api_database_error('Customer Transaction Messages API', $exception);
    }
}

$sessionToken = $_SESSION['csrf_token'] ?? '';
$requestToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
if (!is_string($sessionToken) || $sessionToken === '' ||
    !is_string($requestToken) || !hash_equals($sessionToken, $requestToken)) {
    api_json(403, ['success' => false, 'message' => 'A valid CSRF token is required.']);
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
        $thread = transaction_message_find_thread($pdo, $data['type'], $data['id'], $user['id']);
        if ($thread === null) {
            api_json(404, ['success' => false, 'message' => 'That booking or order is not linked to your account.']);
        }
        transaction_message_mark_read($pdo, $thread, 'guest');
        api_json(200, [
            'success' => true,
            'unread_count' => transaction_message_unread_count($pdo, false, $user['id']),
        ]);
    } catch (PDOException $exception) {
        api_database_error('Customer Transaction Message Read API', $exception);
    }
}

api_reject_unknown_fields($data, ['type', 'id', 'message']);
api_require_fields($data, ['type', 'id', 'message']);
if (!is_string($data['type']) || !in_array($data['type'], ['reservation', 'menu_order'], true) ||
    !is_int($data['id']) || $data['id'] < 1 || !is_string($data['message'])) {
    api_json(422, ['success' => false, 'message' => 'A valid transaction and message are required.']);
}
$message = trim($data['message']);
if ($message === '' || mb_strlen($message) > 2000) {
    api_json(422, ['success' => false, 'message' => 'Messages must contain 1 to 2,000 characters.']);
}

try {
    $pdo = api_database();
    $pdo->beginTransaction();
    $thread = transaction_message_find_thread($pdo, $data['type'], $data['id'], $user['id']);
    if ($thread === null) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'That booking or order is not linked to your account.']);
    }
    $messageId = transaction_message_insert($pdo, $thread, $user['id'], 'guest', $message);
    api_audit($pdo, $user['id'], 'transaction_message.sent', $data['type'], $thread['reference'], [
        'message_id' => $messageId,
        'sender_role' => 'guest',
    ]);
    $pdo->commit();
    api_json(201, ['success' => true, 'message' => 'Your message was sent to the resort team.']);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Customer Transaction Message Send API', $exception);
}
