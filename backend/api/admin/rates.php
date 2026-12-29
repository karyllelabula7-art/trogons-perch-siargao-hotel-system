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
            SELECT nr.id, nr.accommodation_type_id, t.name AS accommodation_name,
                nr.stay_date, nr.amount_pesos, nr.is_active, nr.created_at, nr.updated_at
            FROM nightly_rates AS nr
            JOIN accommodation_types AS t ON t.id = nr.accommodation_type_id
            WHERE nr.id = :id
        ");
        $stmt->execute([':id' => $id]);
        $rate = $stmt->fetch();
        if (!$rate) {
            api_json(404, ['success' => false, 'message' => 'Nightly rate not found.']);
        }
        foreach (['id', 'accommodation_type_id', 'amount_pesos'] as $field) {
            $rate[$field] = (int) $rate[$field];
        }
        $rate['is_active'] = (bool) $rate['is_active'];
        api_json(200, ['success' => true, 'rate' => $rate]);
    }

    $typeId = api_query_integer('accommodation_type_id');
    if (isset($_GET['accommodation_type_id']) && ($typeId === null || $typeId < 1)) {
        api_json(422, ['success' => false, 'message' => 'accommodation_type_id must be a positive integer.']);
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
        SELECT nr.id, nr.accommodation_type_id, t.name AS accommodation_name,
            nr.stay_date, nr.amount_pesos, nr.is_active, nr.created_at, nr.updated_at
        FROM nightly_rates AS nr
        JOIN accommodation_types AS t ON t.id = nr.accommodation_type_id
        WHERE (:type_filter IS NULL OR nr.accommodation_type_id = :type_value)
            AND (:from_filter = '' OR nr.stay_date >= :from_value)
            AND (:to_filter = '' OR nr.stay_date <= :to_value)
        ORDER BY t.name, nr.stay_date, nr.id
    ");
    $stmt->bindValue(':type_filter', $typeId, $typeId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':type_value', $typeId, $typeId === null ? PDO::PARAM_NULL : PDO::PARAM_INT);
    $stmt->bindValue(':from_filter', $from);
    $stmt->bindValue(':from_value', $from);
    $stmt->bindValue(':to_filter', $to);
    $stmt->bindValue(':to_value', $to);
    $stmt->execute();
    $rates = array_map(static function (array $row): array {
        foreach (['id', 'accommodation_type_id', 'amount_pesos'] as $field) {
            $row[$field] = (int) $row[$field];
        }
        $row['is_active'] = (bool) $row['is_active'];
        return $row;
    }, $stmt->fetchAll());
    api_json(200, ['success' => true, 'rates' => $rates]);
}

$id = $method === 'POST' ? null : api_request_id();
$data = $method === 'DELETE' ? [] : api_request_data();
if ($method === 'PATCH') {
    api_reject_unknown_fields($data, ['is_active']);
    api_require_fields($data, ['is_active']);
    if (!is_bool($data['is_active'])) {
        api_json(422, ['success' => false, 'message' => 'Rate status must be true or false.']);
    }
    try {
        $pdo->beginTransaction();
        $currentStmt = $pdo->prepare('SELECT is_active FROM nightly_rates WHERE id = :id FOR UPDATE');
        $currentStmt->execute([':id' => $id]);
        $currentStatus = $currentStmt->fetchColumn();
        if ($currentStatus === false) {
            $pdo->rollBack();
            api_json(404, ['success' => false, 'message' => 'Nightly rate not found.']);
        }
        $pdo->prepare('UPDATE nightly_rates SET is_active = :is_active WHERE id = :id')
            ->execute([':is_active' => (int) $data['is_active'], ':id' => $id]);
        api_audit($pdo, $actor['id'], $data['is_active'] ? 'restore' : 'archive', 'nightly_rate', (string) $id, [
            'previous_is_active' => (bool) $currentStatus,
            'is_active' => $data['is_active'],
        ]);
        $pdo->commit();
        api_json(200, [
            'success' => true,
            'message' => $data['is_active']
                ? 'Nightly rate restored and available for new bookings.'
                : 'Nightly rate archived; existing reservations and payment records are unchanged.',
        ]);
    } catch (PDOException $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        api_database_error('Admin Rate Status API', $exception);
    }
}
api_reject_unknown_fields($data, ['accommodation_type_id', 'stay_date', 'amount_pesos']);
if ($method === 'PUT') {
    api_require_fields($data, ['accommodation_type_id', 'stay_date', 'amount_pesos']);
}

try {
    if ($method === 'DELETE') {
        $stmt = $pdo->prepare('SELECT * FROM nightly_rates WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Nightly rate not found.']);
        }

        $pdo->beginTransaction();
        $pdo->prepare('UPDATE nightly_rates SET is_active = 0 WHERE id = :id')->execute([':id' => $id]);
        api_audit($pdo, $actor['id'], 'archive', 'nightly_rate', (string) $id, [
            'accommodation_type_id' => (int) $current['accommodation_type_id'],
            'stay_date' => $current['stay_date'],
            'amount_pesos' => (int) $current['amount_pesos'],
        ]);
        $pdo->commit();
        api_json(200, ['success' => true, 'message' => 'Nightly rate archived. Existing reservation totals remain unchanged.']);
    }

    $current = null;
    if ($id !== null) {
        $stmt = $pdo->prepare('SELECT * FROM nightly_rates WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $current = $stmt->fetch();
        if (!$current) {
            api_json(404, ['success' => false, 'message' => 'Nightly rate not found.']);
        }
    }
    $typeId = array_key_exists('accommodation_type_id', $data)
        ? api_body_integer($data, 'accommodation_type_id')
        : (int) ($current['accommodation_type_id'] ?? 0);
    $stayDateValue = array_key_exists('stay_date', $data)
        ? api_body_string($data, 'stay_date')
        : (string) ($current['stay_date'] ?? '');
    $amount = array_key_exists('amount_pesos', $data)
        ? api_body_integer($data, 'amount_pesos')
        : (int) ($current['amount_pesos'] ?? -1);

    $stayDate = api_date($stayDateValue, 'stay_date')->format('Y-m-d');
    if ($typeId < 1 || $amount < 0) {
        api_json(422, ['success' => false, 'message' => 'Accommodation type and a non-negative integer rate are required.']);
    }
    $typeStmt = $pdo->prepare('SELECT id FROM accommodation_types WHERE id = :id');
    $typeStmt->execute([':id' => $typeId]);
    if (!$typeStmt->fetchColumn()) {
        api_json(422, ['success' => false, 'message' => 'The selected accommodation type does not exist.']);
    }

    $pdo->beginTransaction();
    if ($method === 'POST') {
        $stmt = $pdo->prepare("
            INSERT INTO nightly_rates (accommodation_type_id, stay_date, amount_pesos)
            VALUES (:type_id, :stay_date, :amount)
        ");
        $stmt->execute([':type_id' => $typeId, ':stay_date' => $stayDate, ':amount' => $amount]);
        $id = (int) $pdo->lastInsertId();
        api_audit($pdo, $actor['id'], 'create', 'nightly_rate', (string) $id, [
            'accommodation_type_id' => $typeId,
            'stay_date' => $stayDate,
            'amount_pesos' => $amount,
        ]);
        $pdo->commit();
        api_json(201, ['success' => true, 'id' => $id, 'message' => 'Nightly rate created.']);
    }

    $stmt = $pdo->prepare("
        UPDATE nightly_rates
        SET accommodation_type_id = :type_id, stay_date = :stay_date, amount_pesos = :amount
        WHERE id = :id
    ");
    $stmt->execute([
        ':type_id' => $typeId,
        ':stay_date' => $stayDate,
        ':amount' => $amount,
        ':id' => $id,
    ]);
    api_audit($pdo, $actor['id'], 'update', 'nightly_rate', (string) $id, [
        'accommodation_type_id' => $typeId,
        'stay_date' => $stayDate,
        'amount_pesos' => $amount,
    ]);
    $pdo->commit();
    api_json(200, ['success' => true, 'id' => $id, 'message' => 'Nightly rate updated.']);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    if ($exception->getCode() === '23000') {
        api_json(409, ['success' => false, 'message' => 'A rate record already exists for that accommodation type and date. Edit or restore the existing record instead.']);
    }
    api_database_error('Admin Rates API', $exception);
}
