<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, PATCH, DELETE');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

$actor = $method === 'GET' ? api_require_role('admin') : api_require_admin_write();
$pdo = api_database();

if ($method === 'GET') {
    $id = api_request_id(false);
    if ($id !== null) {
        $stmt = $pdo->prepare("
            SELECT u.id, u.accommodation_type_id, t.name AS accommodation_name,
                u.unit_code, u.status, u.created_at, u.updated_at
            FROM accommodation_units AS u
            JOIN accommodation_types AS t ON t.id = u.accommodation_type_id
            WHERE u.id = :id
        ");
        $stmt->execute([':id' => $id]);
        $unit = $stmt->fetch();
        if (!$unit) {
            api_json(404, ['success' => false, 'message' => 'Accommodation unit not found.']);
        }
        $unit['id'] = (int) $unit['id'];
        $unit['accommodation_type_id'] = (int) $unit['accommodation_type_id'];
        api_json(200, ['success' => true, 'unit' => $unit]);
    }

    $typeId = api_query_integer('accommodation_type_id');
    if (isset($_GET['accommodation_type_id']) && ($typeId === null || $typeId < 1)) {
        api_json(422, ['success' => false, 'message' => 'accommodation_type_id must be a positive integer.']);
    }
    $status = api_query_string('status');
    if ($status !== '' && !in_array($status, ['active', 'maintenance', 'inactive'], true)) {
        api_json(422, ['success' => false, 'message' => 'Invalid unit status filter.']);
    }

    $sql = "
        SELECT u.id, u.accommodation_type_id, t.name AS accommodation_name,
            u.unit_code, u.status, u.created_at, u.updated_at
        FROM accommodation_units AS u
        JOIN accommodation_types AS t ON t.id = u.accommodation_type_id
        WHERE (:type_filter IS NULL OR u.accommodation_type_id = :type_value)
            AND (:status_filter = '' OR u.status = :status_value)
        ORDER BY t.name, u.unit_code, u.id
    ";
    $stmt = $pdo->prepare($sql);
    $stmt->bindValue(':type_filter', $typeId, $typeId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':type_value', $typeId, $typeId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':status_filter', $status);
    $stmt->bindValue(':status_value', $status);
    $stmt->execute();
    $units = array_map(static function (array $row): array {
        $row['id'] = (int) $row['id'];
        $row['accommodation_type_id'] = (int) $row['accommodation_type_id'];
        return $row;
    }, $stmt->fetchAll());
    api_json(200, ['success' => true, 'units' => $units]);
}

$id = $method === 'POST' ? null : api_request_id();
$data = $method === 'DELETE' ? [] : api_request_data();
api_reject_unknown_fields($data, ['accommodation_type_id', 'unit_code', 'status']);
if ($method === 'PUT') {
    api_require_fields($data, ['accommodation_type_id', 'unit_code', 'status']);
}

try {
    if ($method === 'DELETE') {
        $stmt = $pdo->prepare('SELECT id, unit_code, status FROM accommodation_units WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Accommodation unit not found.']);
        }
        if ($current['status'] === 'inactive') {
            api_json(200, ['success' => true, 'message' => 'Accommodation unit is already inactive.']);
        }

        $pdo->beginTransaction();
        $pdo->prepare("UPDATE accommodation_units SET status = 'inactive' WHERE id = :id")
            ->execute([':id' => $id]);
        api_audit($pdo, $actor['id'], 'deactivate', 'accommodation_unit', (string) $id, [
            'unit_code' => $current['unit_code'],
            'previous_status' => $current['status'],
            'status' => 'inactive',
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Accommodation unit deactivated.']);
    }

    $current = null;
    if ($id !== null) {
        $stmt = $pdo->prepare('SELECT * FROM accommodation_units WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Accommodation unit not found.']);
        }
    }
    $typeId = array_key_exists('accommodation_type_id', $data)
        ? api_body_integer($data, 'accommodation_type_id')
        : (int) ($current['accommodation_type_id'] ?? 0);
    $unitCode = array_key_exists('unit_code', $data)
        ? api_body_string($data, 'unit_code')
        : (string) ($current['unit_code'] ?? '');
    $status = array_key_exists('status', $data)
        ? api_body_string($data, 'status')
        : (string) ($current['status'] ?? 'active');

    if ($typeId < 1 || mb_strlen($unitCode) > 80 ||
        !preg_match('/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u', $unitCode) ||
        !in_array($status, ['active', 'maintenance', 'inactive'], true)) {
        api_json(422, ['success' => false, 'message' => 'One or more accommodation unit fields are invalid.']);
    }

    $typeStmt = $pdo->prepare('SELECT id FROM accommodation_types WHERE id = :id');
    $typeStmt->execute([':id' => $typeId]);
    if (!$typeStmt->fetchColumn()) {
        api_json(422, ['success' => false, 'message' => 'The selected accommodation type does not exist.']);
    }

    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare("
            INSERT INTO accommodation_units (accommodation_type_id, unit_code, status)
            VALUES (:type_id, :unit_code, :status)
        ");
        $stmt->execute([':type_id' => $typeId, ':unit_code' => $unitCode, ':status' => $status]);
        $id = (int) $pdo->lastInsertId();
        api_audit($pdo, $actor['id'], 'create', 'accommodation_unit', (string) $id, [
            'accommodation_type_id' => $typeId,
            'unit_code' => $unitCode,
            'status' => $status,
        ]);
        $pdo->commit();
        api_json(201, ['success' => true, 'id' => $id, 'message' => 'Accommodation unit created.']);
    }

    $stmt = $pdo->prepare("
        UPDATE accommodation_units
        SET accommodation_type_id = :type_id, unit_code = :unit_code, status = :status
        WHERE id = :id
    ");
    $stmt->execute([
        ':type_id' => $typeId,
        ':unit_code' => $unitCode,
        ':status' => $status,
        ':id' => $id,
    ]);
    api_audit($pdo, $actor['id'], 'update', 'accommodation_unit', (string) $id, [
        'accommodation_type_id' => $typeId,
        'unit_code' => $unitCode,
        'status' => $status,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'id' => $id, 'message' => 'Accommodation unit updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($exception->getCode() === '23000') {
        api_json(409, ['success' => false, 'message' => 'The unit code or a linked record conflicts with existing data.']);
    }
    api_database_error('Admin Units API', $exception);
}
