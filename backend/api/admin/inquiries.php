<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'PATCH'], true)) {
    header('Allow: GET, PATCH');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$admin = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();

if ($method === 'GET') {
    try {
        $stmt = $pdo->query("
            SELECT id, name, email, phone, subject, message, status, created_at, updated_at
            FROM contact_inquiries
            ORDER BY created_at DESC, id DESC
            LIMIT 500
        ");
        $inquiries = array_map(static function (array $inquiry): array {
            $inquiry['id'] = (int) $inquiry['id'];
            return $inquiry;
        }, $stmt->fetchAll());
        api_json(200, ['success' => true, 'inquiries' => $inquiries]);
    } catch (PDOException $exception) {
        api_database_error('Admin Contact Inquiries API', $exception);
    }
}

$data = api_request_data();
api_reject_unknown_fields($data, ['id', 'status']);
api_require_fields($data, ['id', 'status']);
if (!is_int($data['id']) || $data['id'] < 1 || !is_string($data['status']) ||
    !in_array($data['status'], ['new', 'in_progress', 'responded', 'closed'], true)) {
    api_json(422, ['success' => false, 'message' => 'A valid inquiry id and status are required.']);
}

try {
    $pdo->beginTransaction();
    $stmt = $pdo->prepare('SELECT status FROM contact_inquiries WHERE id = :id FOR UPDATE');
    $stmt->execute([':id' => $data['id']]);
    $currentStatus = $stmt->fetchColumn();
    if ($currentStatus === false) {
        $pdo->rollBack();
        api_json(404, ['success' => false, 'message' => 'Inquiry not found.']);
    }

    $update = $pdo->prepare('UPDATE contact_inquiries SET status = :status WHERE id = :id');
    $update->execute([':status' => $data['status'], ':id' => $data['id']]);
    api_audit($pdo, $admin['id'], 'contact_inquiry.status_changed', 'contact_inquiry', (string) $data['id'], [
        'from_status' => $currentStatus,
        'to_status' => $data['status'],
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'message' => 'Inquiry status updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    api_database_error('Admin Contact Inquiry Update API', $exception);
}
