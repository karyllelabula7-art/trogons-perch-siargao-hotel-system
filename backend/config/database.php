<?php
/**
 * Database Configuration - Trogon's Perch Booking System
 * MySQL Connection via PDO
 */

$appEnvironment = getenv('APP_ENV');
$appEnvironment = is_string($appEnvironment) && trim($appEnvironment) !== ''
    ? strtolower(trim($appEnvironment))
    : 'development';
$useLocalDefaults = in_array($appEnvironment, ['development', 'test'], true);
$readDatabaseSetting = static function (string $name, string $default): string {
    $value = getenv($name);
    return $value === false ? $default : trim($value);
};

define('APP_ENVIRONMENT', $appEnvironment);
define('DB_HOST', $readDatabaseSetting('DB_HOST', $useLocalDefaults ? 'localhost' : ''));
define('DB_PORT', $readDatabaseSetting('DB_PORT', '3306'));
define('DB_NAME', $readDatabaseSetting('DB_NAME', $useLocalDefaults ? 'trogons_perch_db' : ''));
define('DB_USER', $readDatabaseSetting('DB_USER', $useLocalDefaults ? 'root' : ''));
define('DB_PASS', $readDatabaseSetting('DB_PASS', ''));
define('DB_CHARSET', $readDatabaseSetting('DB_CHARSET', 'utf8mb4'));

// ─── PDO Connection ──────────────────────────────────────────────────────────
class Database {
    private static ?PDO $instance = null;

    /**
     * Get singleton PDO instance
     */
    public static function getConnection(): PDO {
        if (self::$instance === null) {
            self::validateConfiguration();
            $dsn = sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=%s',
                DB_HOST, DB_PORT, DB_NAME, DB_CHARSET
            );

            $options = [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,  // Throw exceptions on error
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,        // Return associative arrays
                PDO::ATTR_EMULATE_PREPARES   => false,                   // Use real prepared statements
                PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
            ];

            try {
                self::$instance = new PDO($dsn, DB_USER, DB_PASS, $options);
            } catch (PDOException $e) {
                // Log error securely — never expose raw error to end-users
                error_log('[DB Connection Error] ' . $e->getMessage());
                http_response_code(500);
                die(json_encode([
                    'success' => false,
                    'message' => 'Database connection failed. Please try again later.'
                ]));
            }
        }

        return self::$instance;
    }

    private static function validateConfiguration(): void
    {
        $allowedEnvironments = ['development', 'test', 'staging', 'production'];
        $issues = [];
        if (!in_array(APP_ENVIRONMENT, $allowedEnvironments, true)) {
            $issues[] = 'APP_ENV must be development, test, staging, or production';
        }

        if (in_array(APP_ENVIRONMENT, ['staging', 'production'], true)) {
            foreach (['DB_HOST' => DB_HOST, 'DB_NAME' => DB_NAME, 'DB_USER' => DB_USER, 'DB_PASS' => DB_PASS] as $name => $value) {
                if ($value === '') {
                    $issues[] = $name . ' is required';
                }
            }
            if (strtolower(DB_USER) === 'root') {
                $issues[] = 'DB_USER must not be root outside local development';
            }
        }

        if (!ctype_digit(DB_PORT) || (int) DB_PORT < 1 || (int) DB_PORT > 65535) {
            $issues[] = 'DB_PORT must be a valid TCP port';
        }
        if (!preg_match('/^[A-Za-z0-9_]+$/', DB_CHARSET)) {
            $issues[] = 'DB_CHARSET is invalid';
        }

        if ($issues !== []) {
            error_log('[DB Configuration Error] ' . implode('; ', $issues));
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: no-store');
            echo json_encode([
                'success' => false,
                'message' => 'The server database configuration is incomplete. Please contact the site administrator.',
            ]);
            exit(1);
        }
    }

    // Prevent cloning & unserialization (singleton pattern)
    private function __clone() {}
    public function __wakeup() {}
}
