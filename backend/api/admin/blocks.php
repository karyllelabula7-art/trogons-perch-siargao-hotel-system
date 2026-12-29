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
            SELECT b.id, b.unit_id, u.unit_code, b.starts_on, b.ends_on,
                b.block_type, b.reason, b.is_active, b.created_by, b.created_at
            FROM availability_blocks AS b
            JOIN accommodation_units AS u ON u.id = b.unit_id
            WHERE b.id = :id
        ");
        $stmt->execute([':id' => $id]);
        $block = $stmt->fetch();
        if (!$block) {
            api_json(404, ['success' => false, 'message' => 'Availability block not found.']);
        }
        foreach (['id', 'unit_id', 'created_by'] as $field) {
            if ($block[$field] !== null) {
                $block[$field] = (int) $block[$field];
            }
        }
        $block['is_active'] = (bool) $block['is_active'];
        api_json(200, ['success' => true, 'block' => $block]);
    }

    $unitId = api_query_integer('unit_id');
    if (isset($_GET['unit_id']) && ($unitId === null || $unitId < 1)) {
        api_json(422, ['success' => false, 'message' => 'unit_id must be a positive integer.']);
    }
    $from = api_query_string('from');
    $to = api_query_string('to');
    if ($from !== '') {
        $from = api_date($from, 'from')->format('Y-m-d');
    }
    if ($to !== '') {
        $to = api_date($to, 'to')->format('Y-m-d');
    }
    if ($from !== '' && $to !== '' && $to < $from) {
        api_json(422, ['success' => false, 'message' => 'to must be on or after from.']);
    }

    $stmt = $pdo->prepare("
        SELECT b.id, b.unit_id, u.unit_code, b.starts_on, b.ends_on,
            b.block_type, b.reason, b.is_active, b.created_by, b.created_at
        FROM availability_blocks AS b
        JOIN accommodation_units AS u ON u.id = b.unit_id
        WHERE (:unit_filter IS NULL OR b.unit_id = :unit_value)
            AND (:from_filter = '' OR b.ends_on > :from_value)
            AND (:to_filter = '' OR b.starts_on < :to_value)
        ORDER BY b.starts_on, b.id
    ");
    $stmt->bindValue(':unit_filter', $unitId, $unitId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':unit_value', $unitId, $unitId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':from_filter', $from);
    $stmt->bindValue(':from_value', $from);
    $stmt->bindValue(':to_filter', $to);
    $stmt->bindValue(':to_value', $to);
    $stmt->execute();
    $blocks = array_map(static function (array $row): array {
        foreach (['id', 'unit_id', 'created_by'] as $field) {
            if ($row[$field] !== null) {
                $row[$field] = (int) $row[$field];
            }
        }
        $row['is_active'] = (bool) $row['is_active'];
        return $row;
    }, $stmt->fetchAll());
    api_json(200, ['success' => true, 'blocks' => $blocks]);
}

$id = $method === 'POST' ? null : api_request_id();
$data = $method === 'DELETE' ? [] : api_request_data();
if ($method === 'PATCH') {
    api_reject_unknown_fields($data, ['is_active']);
    api_require_fields($data, ['is_active']);
    if (!is_bool($data['is_active'])) {
        api_json(422, ['success' => false, 'message' => 'Block status must be true or false.']);
    }

    try {
        $pdo->beginTransaction();
        $currentStmt = $pdo->prepare('SELECT * FROM availability_blocks WHERE id = :id FOR UPDATE');
        $currentStmt->execute([':id' => $id]);
        $current = $currentStmt->fetch();
        if (!$current) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Availability block not found.']);
        }
        if ($data['is_active'] && !(bool) $current['is_active']) {
            $reservationStmt = $pdo->prepare("
                SELECT booking_reference
                FROM reservations
                WHERE unit_id = :unit_id
                    AND check_in < :ends_on
                    AND COALESCE(actual_check_out, check_out) > :starts_on
                    AND (
                        status IN ('pending_confirmation','confirmed','checked_in','completed')
                        OR (status = 'pending_payment' AND hold_expires_at > UTC_TIMESTAMP())
                    )
                LIMIT 1
            ");
            $reservationStmt->execute([
                ':unit_id' => $current['unit_id'],
                ':ends_on' => $current['ends_on'],
                ':starts_on' => $current['starts_on'],
            ]);
            if ($reservationStmt->fetchColumn()) {
                $pdo->rollBack();
                api_json(409, ['success' => false, 'message' => 'This archived block overlaps an active reservation and cannot be restored yet.']);
            }
        }
        $pdo->prepare('UPDATE availability_blocks SET is_active = :is_active WHERE id = :id')
            ->execute([':is_active' => (int) $data['is_active'], ':id' => $id]);
        api_audit($pdo, $actor['id'], $data['is_active'] ? 'restore' : 'archive', 'availability_block', (string) $id, [
            'previous_is_active' => (bool) $current['is_active'],
            'is_active' => $data['is_active'],
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'message' => $data['is_active']
                ? 'Availability block restored; those dates are unavailable to guests.'
                : 'Availability block archived; those dates are now open unless another booking or block applies.',
        ]);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Availability Block Status API', $exception);
    }
}
api_reject_unknown_fields($data, ['unit_id', 'starts_on', 'ends_on', 'block_type', 'reason']);
if ($method === 'PUT') {
    api_require_fields($data, ['unit_id', 'starts_on', 'ends_on', 'block_type', 'reason']);
}

try {
    if ($method === 'DELETE') {
        $stmt = $pdo->prepare('SELECT * FROM availability_blocks WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Availability block not found.']);
        }
        $pdo->beginTransaction();
        $pdo->prepare('UPDATE availability_blocks SET is_active = 0 WHERE id = :id')->execute([':id' => $id]);
        api_audit($pdo, $actor['id'], 'archive', 'availability_block', (string) $id, [
            'unit_id' => (int) $current['unit_id'],
            'starts_on' => $current['starts_on'],
            'ends_on' => $current['ends_on'],
            'block_type' => $current['block_type'],
            'reason' => $current['reason'],
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Availability block archived. The dates are now open unless another booking or block applies.']);
    }

    $current = null;
    if ($id !== null) {
        $stmt = $pdo->prepare('SELECT * FROM availability_blocks WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Availability block not found.']);
        }
    }
    $unitId = array_key_exists('unit_id', $data)
        ? api_body_integer($data, 'unit_id')
        : (int) ($current['unit_id'] ?? 0);
    $startsOnValue = array_key_exists('starts_on', $data)
        ? api_body_string($data, 'starts_on')
        : (string) ($current['starts_on'] ?? '');
    $endsOnValue = array_key_exists('ends_on', $data)
        ? api_body_string($data, 'ends_on')
        : (string) ($current['ends_on'] ?? '');
    $blockType = array_key_exists('block_type', $data)
        ? api_body_string($data, 'block_type')
        : (string) ($current['block_type'] ?? '');
    $reason = array_key_exists('reason', $data)
        ? api_body_string($data, 'reason', false)
        : ($current['reason'] ?? null);

    $startsOn = api_date($startsOnValue, 'starts_on')->format('Y-m-d');
    $endsOn = api_date($endsOnValue, 'ends_on')->format('Y-m-d');
    if ($unitId < 1 || $endsOn <= $startsOn ||
        !in_array($blockType, ['maintenance', 'owner_hold', 'other'], true) ||
        ($reason !== null && mb_strlen($reason) > 500)) {
        api_json(422, ['success' => false, 'message' => 'One or more availability block fields are invalid.']);
    }
    $unitStmt = $pdo->prepare('SELECT id FROM accommodation_units WHERE id = :id');
    $unitStmt->execute([':id' => $unitId]);
    if (!$unitStmt->fetchColumn()) {
        api_json(422, ['success' => false, 'message' => 'The selected accommodation unit does not exist.']);
    }

    if ($method === 'POST' || (int) ($current['is_active'] ?? 0) === 1) {
        $reservationStmt = $pdo->prepare("
            SELECT booking_reference
            FROM reservations
            WHERE unit_id = :unit_id
                AND check_in < :ends_on
                AND COALESCE(actual_check_out, check_out) > :starts_on
                AND (
                    status IN ('pending_confirmation','confirmed','checked_in','completed')
                    OR (status = 'pending_payment' AND hold_expires_at > UTC_TIMESTAMP())
                )
            LIMIT 1
        ");
        $reservationStmt->execute([
            ':unit_id' => $unitId,
            ':ends_on' => $endsOn,
            ':starts_on' => $startsOn,
        ]);
        if ($reservationStmt->fetchColumn()) {
            api_json(409, ['success' => false, 'message' => 'This block overlaps an active reservation.']);
        }
    }

    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare("
            INSERT INTO availability_blocks
                (unit_id, starts_on, ends_on, block_type, reason, created_by)
            VALUES
                (:unit_id, :starts_on, :ends_on, :block_type, :reason, :created_by)
        ");
        $stmt->execute([
            ':unit_id' => $unitId,
            ':starts_on' => $startsOn,
            ':ends_on' => $endsOn,
            ':block_type' => $blockType,
            ':reason' => $reason,
            ':created_by' => $actor['id'],
        ]);
        $id = (int) $pdo->lastInsertId();
        api_audit($pdo, $actor['id'], 'create', 'availability_block', (string) $id, [
            'unit_id' => $unitId,
            'starts_on' => $startsOn,
            'ends_on' => $endsOn,
            'block_type' => $blockType,
            'reason' => $reason,
        ]);
        $pdo->commit();
        api_json(201, ['success' => true, 'id' => $id, 'message' => 'Availability block created.']);
    }

    $stmt = $pdo->prepare("
        UPDATE availability_blocks
        SET unit_id = :unit_id, starts_on = :starts_on, ends_on = :ends_on,
            block_type = :block_type, reason = :reason
        WHERE id = :id
    ");
    $stmt->execute([
        ':unit_id' => $unitId,
        ':starts_on' => $startsOn,
        ':ends_on' => $endsOn,
        ':block_type' => $blockType,
        ':reason' => $reason,
        ':id' => $id,
    ]);
    api_audit($pdo, $actor['id'], 'update', 'availability_block', (string) $id, [
        'unit_id' => $unitId,
        'starts_on' => $startsOn,
        'ends_on' => $endsOn,
        'block_type' => $blockType,
        'reason' => $reason,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'id' => $id, 'message' => 'Availability block updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($exception->getCode() === '23000') {
        api_json(409, ['success' => false, 'message' => 'The block references a record that conflicts with existing data.']);
    }
    api_database_error('Admin Availability Blocks API', $exception);
}
