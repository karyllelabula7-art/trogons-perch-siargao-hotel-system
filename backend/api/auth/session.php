<?php
/**
 * GET /backend/api/auth/session.php
 * Returns the currently logged-in user's data from the PHP session.
 *
 * Returns JSON:
 *   { success: true,  user: { id, name, first_name, email, role, initials, member_since, profile_image_url } }
 *   { success: false, message: 'Not authenticated.' }
 */

header('Content-Type: application/json');
header('Cache-Control: no-store');

require_once __DIR__ . '/../shared/http.php';
api_start_session();

if (empty($_SESSION['user_id'])) {
    http_response_code(401);
    echo json_encode(['success' => false, 'message' => 'Not authenticated.']);
    exit;
}

// Pull from DB to get fresh data (in case anything changed)
try {
    $pdo = api_database();
    $stmt = $pdo->prepare('
        SELECT id, first_name, last_name, email, profile_image_url, phone, role, created_at
        FROM users
        WHERE id = :id AND is_active = 1
        LIMIT 1
    ');
    $stmt->execute([':id' => $_SESSION['user_id']]);
    $user = $stmt->fetch();

    if (!$user) {
        // Session exists but user deleted/banned
        session_destroy();
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Account not found.']);
        exit;
    }

    // Build initials (e.g. "JD" for John Doe)
    $initials = strtoupper(
        mb_substr($user['first_name'], 0, 1) .
        mb_substr($user['last_name'], 0, 1)
    );

    // Format member since (e.g. "November 2026")
    $memberSince = date('F Y', strtotime($user['created_at']));
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    echo json_encode([
        'success' => true,
        'user' => [
            'id' => (int) $user['id'],
            'first_name' => $user['first_name'],
            'last_name' => $user['last_name'],
            'name' => $user['first_name'] . ' ' . $user['last_name'],
            'email' => $user['email'],
            'profile_image_url' => $user['profile_image_url'] ?? null,
            'phone' => $user['phone'] ?? '',
            'role' => $user['role'],
            'initials' => $initials,
            'member_since' => $memberSince,
        ],
        'csrf_token' => $_SESSION['csrf_token'],
    ]);

} catch (PDOException $e) {
    error_log('[Session API Error] ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error.']);
}
