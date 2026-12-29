<?php

require_once __DIR__ . '/../shared/system-settings.php';

api_require_method('GET');

try {
    $settings = api_load_system_settings(api_database());
    api_json(200, [
        'success' => true,
        'settings' => api_public_system_settings($settings),
    ]);
} catch (PDOException $exception) {
    api_database_error('Public System Settings API', $exception);
}
