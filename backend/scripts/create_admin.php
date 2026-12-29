<?php

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config/database.php';

function prompt(string $label): string
{
    fwrite(STDOUT, $label . ': ');
    $value = fgets(STDIN);
    if ($value === false) {
        throw new RuntimeException('Unable to read input from the terminal.');
    }

    return trim($value);
}

function promptHidden(string $label): string
{
    $prompt = "'" . str_replace("'", "''", $label) . "'";
    $script = '$secure = Read-Host -Prompt ' . $prompt . ' -AsSecureString; '
        . '$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure); '
        . 'try { [Console]::Out.Write("TP_ADMIN_PASSWORD:" + [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)) } '
        . 'finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }';

    $process = proc_open(
        ['powershell.exe', '-NoLogo', '-NoProfile', '-Command', $script],
        [
            0 => ['file', 'php://stdin', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w'],
        ],
        $pipes
    );

    if (!is_resource($process)) {
        throw new RuntimeException('Could not start the hidden password prompt in PowerShell.');
    }

    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $error = stream_get_contents($pipes[2]);
    fclose($pipes[2]);
    $exitCode = proc_close($process);

    $marker = 'TP_ADMIN_PASSWORD:';
    $markerPosition = strrpos($output, $marker);
    if ($exitCode !== 0 || $markerPosition === false) {
        throw new RuntimeException('The hidden password prompt failed: ' . trim($error));
    }

    return rtrim(substr($output, $markerPosition + strlen($marker)), "\r\n");
}

try {
    fwrite(STDOUT, "Create a Trogon's Perch admin account\n\n");

    $firstName = prompt('First name');
    $lastName = prompt('Last name');
    $email = strtolower(prompt('Email'));

    if ($firstName === '' || $lastName === '' || mb_strlen($firstName) > 80 || mb_strlen($lastName) > 80) {
        throw new RuntimeException('Enter a first and last name, each no longer than 80 characters.');
    }
    if (mb_strlen($email) > 180 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new RuntimeException('Enter a valid email address no longer than 180 characters.');
    }

    $password = promptHidden('Admin password (input hidden)');
    $confirmation = promptHidden('Confirm admin password (input hidden)');
    if (mb_strlen($password) < 12) {
        throw new RuntimeException('Use an admin password with at least 12 characters.');
    }
    if ($password !== $confirmation) {
        throw new RuntimeException('The passwords do not match.');
    }

    $pdo = Database::getConnection();
    $existing = $pdo->prepare('SELECT id, role, is_active FROM users WHERE email = :email LIMIT 1');
    $existing->execute([':email' => $email]);
    $account = $existing->fetch();
    if ($account && $account['role'] !== 'admin') {
        throw new RuntimeException('That email belongs to a non-admin account. No account was changed.');
    }
    if ($account && !(bool) $account['is_active']) {
        throw new RuntimeException('That admin account is inactive. No account was changed.');
    }

    $passwordHash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    if ($account) {
        $update = $pdo->prepare('
            UPDATE users
            SET first_name = :first_name, last_name = :last_name, password_hash = :password_hash
            WHERE id = :id
        ');
        $update->execute([
            ':first_name' => $firstName,
            ':last_name' => $lastName,
            ':password_hash' => $passwordHash,
            ':id' => $account['id'],
        ]);
        fwrite(STDOUT, "\nAdmin account password reset. Sign in at pages/auth/login/login.html.\n");
    } else {
        $insert = $pdo->prepare('
            INSERT INTO users (first_name, last_name, email, password_hash, role, is_active)
            VALUES (:first_name, :last_name, :email, :password_hash, "admin", 1)
        ');
        $insert->execute([
            ':first_name' => $firstName,
            ':last_name' => $lastName,
            ':email' => $email,
            ':password_hash' => $passwordHash,
        ]);
        fwrite(STDOUT, "\nAdmin account created. Sign in at pages/auth/login/login.html.\n");
    }

} catch (RuntimeException $e) {
    fwrite(STDERR, "\nSetup stopped: " . $e->getMessage() . "\n");
    exit(1);
} catch (PDOException $e) {
    error_log('[Create Admin CLI] ' . $e->getMessage());
    fwrite(STDERR, "\nDatabase error. Check that MySQL is running and the users table exists.\n");
    exit(1);
}
