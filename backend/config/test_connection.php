<?php
/**
 * Connection Test Script
 * Visit: http://localhost/trogons-perch-booking-system/backend/config/test_connection.php
 * DELETE THIS FILE after verifying the connection!
 */

require_once __DIR__ . '/database.php';

echo '<style>body{font-family:monospace;padding:2rem;background:#1a1a2e;color:#eee;}
.ok{color:#4ade80;} .err{color:#f87171;} pre{background:#0f0f1a;padding:1rem;border-radius:8px;}</style>';

echo '<h2>🔌 Trogon\'s Perch — DB Connection Test</h2>';

try {
    $pdo = Database::getConnection();
    $stmt = $pdo->query('SELECT VERSION() AS version, DATABASE() AS db_name, NOW() AS server_time');
    $row = $stmt->fetch();

    echo '<p class="ok">✅ Connection SUCCESSFUL!</p>';
    echo '<pre>';
    echo '  MySQL Version : ' . htmlspecialchars($row['version']) . "\n";
    echo '  Database      : ' . htmlspecialchars($row['db_name']) . "\n";
    echo '  Server Time   : ' . htmlspecialchars($row['server_time']) . "\n";
    echo '</pre>';
    echo '<p style="color:#facc15;">⚠️  Remember to DELETE this file before going live!</p>';

} catch (Throwable $e) {
    echo '<p class="err">❌ Connection FAILED: ' . htmlspecialchars($e->getMessage()) . '</p>';
    echo '<pre>Check your credentials in: backend/config/database.php</pre>';
}
