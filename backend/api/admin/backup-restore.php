<?php

require_once __DIR__ . '/../shared/http.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    api_json(405, ['success' => false, 'message' => 'Method not allowed.']);
}

function api_quote_backup_identifier(string $name): string
{
    if (!preg_match('/\A[A-Za-z0-9_]+\z/', $name)) {
        throw new InvalidArgumentException('A database identifier is invalid.');
    }
    return '`' . $name . '`';
}

function api_backup_value(PDO $pdo, mixed $value): string
{
    if ($value === null) {
        return 'NULL';
    }
    if (is_bool($value)) {
        return $value ? '1' : '0';
    }
    if (is_int($value) || is_float($value)) {
        return (string) $value;
    }
    if (!is_string($value)) {
        throw new InvalidArgumentException('A database value cannot be backed up.');
    }
    $quoted = $pdo->quote($value);
    if ($quoted === false) {
        throw new RuntimeException('A database value could not be quoted for backup.');
    }
    return $quoted;
}

function api_build_database_backup(PDO $pdo): array
{
    $databaseName = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
    if ($databaseName === '') {
        throw new RuntimeException('The active database name is unavailable.');
    }

    $tableRows = $pdo->query(
        "SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'"
    )->fetchAll(PDO::FETCH_NUM);
    $tableNames = array_map(static fn(array $row): string => (string) $row[0], $tableRows);

    $sql = "-- Trogon's Perch database backup\n";
    $sql .= "-- Database: " . $databaseName . "\n";
    $sql .= "-- Generated: " . gmdate('Y-m-d\TH:i:s\Z') . "\n";
    $sql .= "-- Restore this file only with the Trogon's Perch admin Backup & Restore tool.\n\n";
    $sql .= "SET FOREIGN_KEY_CHECKS=0;\n";
    $sql .= "SET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\n";
    $sql .= "SET time_zone='+08:00';\n";
    $sql .= "START TRANSACTION;\n\n";

    foreach ($tableNames as $tableName) {
        $quotedTable = api_quote_backup_identifier($tableName);
        $createRow = $pdo->query('SHOW CREATE TABLE ' . $quotedTable)->fetch(PDO::FETCH_NUM);
        if (!is_array($createRow) || !isset($createRow[1]) || !is_string($createRow[1])) {
            throw new RuntimeException('The schema for a database table could not be read.');
        }

        $sql .= "DROP TABLE IF EXISTS " . $quotedTable . ";\n";
        $sql .= rtrim($createRow[1], "; \t\r\n") . ";\n";

        $rows = $pdo->query('SELECT * FROM ' . $quotedTable)->fetchAll(PDO::FETCH_ASSOC);
        if ($rows !== []) {
            $columns = array_keys($rows[0]);
            $quotedColumns = array_map('api_quote_backup_identifier', $columns);
            $insertPrefix = 'INSERT INTO ' . $quotedTable . ' (' .
                implode(', ', $quotedColumns) . ") VALUES\n";
            $values = [];
            foreach ($rows as $row) {
                $rowValues = [];
                foreach ($columns as $column) {
                    $rowValues[] = api_backup_value($pdo, $row[$column]);
                }
                $values[] = '(' . implode(', ', $rowValues) . ')';
            }
            $sql .= $insertPrefix . implode(",\n", $values) . ";\n";
        }
        $sql .= "\n";
    }

    $sql .= "COMMIT;\n";
    $sql .= "SET FOREIGN_KEY_CHECKS=1;\n";

    return [
        'sql' => $sql,
        'table_count' => count($tableNames),
    ];
}

function api_split_backup_sql(string $sql): array
{
    $statements = [];
    $buffer = '';
    $state = 'normal';
    $quote = '';
    $length = strlen($sql);

    for ($index = 0; $index < $length; $index++) {
        $character = $sql[$index];
        $next = $index + 1 < $length ? $sql[$index + 1] : '';

        if ($state === 'line_comment') {
            if ($character === "\n" || $character === "\r") {
                $state = 'normal';
            }
            continue;
        }
        if ($state === 'block_comment') {
            if ($character === '*' && $next === '/') {
                $state = 'normal';
                $index++;
            }
            continue;
        }
        if ($state !== 'normal') {
            $buffer .= $character;
            if ($character === '\\' && $next !== '') {
                $buffer .= $next;
                $index++;
                continue;
            }
            if ($character === $quote) {
                if ($next === $quote) {
                    $buffer .= $next;
                    $index++;
                } else {
                    $state = 'normal';
                }
            }
            continue;
        }

        if ($character === '-' && $next === '-') {
            $state = 'line_comment';
            $index++;
            continue;
        }
        if ($character === '#') {
            $state = 'line_comment';
            continue;
        }
        if ($character === '/' && $next === '*') {
            $state = 'block_comment';
            $index++;
            continue;
        }
        if ($character === "'" || $character === '"' || $character === '`') {
            $state = 'quote';
            $quote = $character;
            $buffer .= $character;
            continue;
        }
        if ($character === ';') {
            $statement = trim($buffer);
            if ($statement !== '') {
                $statements[] = $statement;
            }
            $buffer = '';
            continue;
        }
        $buffer .= $character;
    }

    $statement = trim($buffer);
    if ($statement !== '') {
        $statements[] = $statement;
    }
    return $statements;
}

function api_validate_backup_statement(string $statement): void
{
    $normalized = preg_replace('/\s+/', ' ', trim($statement));
    if (!is_string($normalized)) {
        throw new InvalidArgumentException('A restore statement could not be read.');
    }
    $allowed = [
        '/\ASET FOREIGN_KEY_CHECKS=0\z/i',
        '/\ASET FOREIGN_KEY_CHECKS=1\z/i',
        "/\ASET SQL_MODE='NO_AUTO_VALUE_ON_ZERO'\z/i",
        "/\ASET time_zone='\\+08:00'\z/i",
        '/\ASTART TRANSACTION\z/i',
        '/\ACOMMIT\z/i',
        '/\ADROP TABLE IF EXISTS `[A-Za-z0-9_]+`\z/i',
        '/\ACREATE TABLE `[A-Za-z0-9_]+` \(.+\) ENGINE=.+\z/is',
        '/\AINSERT INTO `[A-Za-z0-9_]+` \([^)]+\) VALUES(?:\s|\n|\r).+\z/is',
    ];
    $isAllowed = false;
    foreach ($allowed as $pattern) {
        if (preg_match($pattern, $normalized) === 1) {
            $isAllowed = true;
            break;
        }
    }
    if (!$isAllowed) {
        throw new InvalidArgumentException('The backup contains an unsupported SQL statement.');
    }
}

function api_validate_database_backup(string $sql): array
{
    $header = "-- Trogon's Perch database backup";
    if (!str_starts_with($sql, $header)) {
        throw new InvalidArgumentException('This is not a Trogon\'s Perch database backup file.');
    }

    $statements = api_split_backup_sql($sql);
    foreach ($statements as $statement) {
        api_validate_backup_statement($statement);
    }
    if ($statements === []) {
        throw new InvalidArgumentException('The backup file does not contain database statements.');
    }
    return $statements;
}

function api_restore_database_backup(PDO $pdo, string $sql): int
{
    $statements = api_validate_database_backup($sql);
    $tableCount = 0;
    foreach ($statements as $statement) {
        if (preg_match('/\ACREATE TABLE\b/i', $statement) === 1) {
            $tableCount++;
        }
        $pdo->exec($statement);
    }
    return $tableCount;
}

if ($method === 'GET') {
    api_require_role('admin');
    try {
        $pdo = api_database();
        $backup = api_build_database_backup($pdo);
        $filename = 'trogons-perch-backup-' . gmdate('Y-m-d-His') . '.sql';
        header('Content-Type: application/sql; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        echo $backup['sql'];
        exit;
    } catch (PDOException $exception) {
        api_database_error('Admin Database Backup API', $exception);
    } catch (InvalidArgumentException | RuntimeException $exception) {
        api_json(500, [
            'success' => false,
            'message' => 'The database backup could not be created.',
        ]);
    }
}

$admin = api_require_admin_write();
$upload = $_FILES['backup_file'] ?? null;
if (
    !is_array($upload) || !isset($upload['error'], $upload['tmp_name'], $upload['size']) ||
    !is_int($upload['error']) || !is_string($upload['tmp_name']) || !is_numeric($upload['size'])
) {
    api_json(422, ['success' => false, 'message' => 'Choose a database backup file to restore.']);
}
if ($upload['error'] !== UPLOAD_ERR_OK) {
    $message = $upload['error'] === UPLOAD_ERR_INI_SIZE || $upload['error'] === UPLOAD_ERR_FORM_SIZE
        ? 'The backup file is larger than the server upload limit.'
        : 'The backup file could not be uploaded. Please choose it again.';
    api_json(422, ['success' => false, 'message' => $message]);
}
if (!is_uploaded_file($upload['tmp_name'])) {
    api_json(422, ['success' => false, 'message' => 'The uploaded backup file is invalid.']);
}
$uploadSize = (int) $upload['size'];
if ($uploadSize < 1 || $uploadSize > 50 * 1024 * 1024) {
    api_json(422, ['success' => false, 'message' => 'The backup file must be between 1 byte and 50 MB.']);
}
$sql = @file_get_contents($upload['tmp_name']);
if (!is_string($sql) || $sql === '') {
    api_json(422, ['success' => false, 'message' => 'The backup file could not be read.']);
}

try {
    api_validate_database_backup($sql);
} catch (InvalidArgumentException $exception) {
    api_json(422, ['success' => false, 'message' => $exception->getMessage()]);
}

try {
    $pdo = api_database();
    $currentBackup = api_build_database_backup($pdo);
    $tableCount = null;
    try {
        $tableCount = api_restore_database_backup($pdo, $sql);
    } catch (PDOException | InvalidArgumentException $restoreException) {
        try {
            api_restore_database_backup($pdo, $currentBackup['sql']);
        } catch (PDOException | InvalidArgumentException $recoveryException) {
            api_json(500, [
                'success' => false,
                'message' => 'Restore failed and the previous database could not be recovered. Contact the system administrator immediately.',
            ]);
        }
        api_json(500, [
            'success' => false,
            'message' => 'Restore failed. The previous database was recovered.',
        ]);
    }

    api_json(200, [
        'success' => true,
        'message' => 'Database restored successfully.',
        'table_count' => $tableCount,
    ]);
} catch (PDOException $exception) {
    api_database_error('Admin Database Restore API', $exception);
} catch (InvalidArgumentException | RuntimeException $exception) {
    api_json(422, [
        'success' => false,
        'message' => $exception->getMessage(),
    ]);
}
