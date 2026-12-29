<?php

require_once __DIR__ . '/../shared/http.php';

api_require_method('POST');

$data = api_request_data();
api_reject_unknown_fields($data, ['name', 'email', 'phone', 'subject', 'message']);
api_require_fields($data, ['name', 'email', 'subject', 'message']);

$name = api_body_string($data, 'name');
$email = strtolower((string) api_body_string($data, 'email'));
$phone = api_body_string($data, 'phone', false);
$subject = api_body_string($data, 'subject');
$message = api_body_string($data, 'message');
$subjects = [
    'villa' => 'Bespoke Oceanfront Villa Stay',
    'canopy' => 'Treetop Canopy Suite Inquiry',
    'room' => 'Room Availability Inquiry',
    'experience' => 'Experience Inquiry',
    'takeover' => 'Exclusive Full Resort Takeover',
    'transfer' => 'Airport Shuttle & Private Tours',
];

if (
    mb_strlen($name) > 120 || mb_strlen($email) > 254 ||
    !filter_var($email, FILTER_VALIDATE_EMAIL) ||
    ($phone !== null && mb_strlen($phone) > 30) ||
    !isset($subjects[$subject]) ||
    mb_strlen($message) < 10 || mb_strlen($message) > 5000
) {
    api_json(422, ['success' => false, 'message' => 'Please check the inquiry details and try again.']);
}

try {
    $pdo = api_database();
    $rateLimit = $pdo->prepare("
        SELECT COUNT(*)
        FROM contact_inquiries
        WHERE email = :email AND created_at >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)
    ");
    $rateLimit->execute([':email' => $email]);
    if ((int) $rateLimit->fetchColumn() >= 3) {
        api_json(429, ['success' => false, 'message' => 'Too many inquiries were sent recently. Please try again in a few minutes.']);
    }

    $insert = $pdo->prepare("
        INSERT INTO contact_inquiries (name, email, phone, subject, message)
        VALUES (:name, :email, :phone, :subject, :message)
    ");
    $insert->execute([
        ':name' => $name,
        ':email' => $email,
        ':phone' => $phone,
        ':subject' => $subjects[$subject],
        ':message' => $message,
    ]);

    api_json(201, ['success' => true, 'message' => 'Your inquiry has been sent to the Trogon’s Perch team.']);
} catch (PDOException $exception) {
    api_database_error('Public Contact Inquiry API', $exception);
}
