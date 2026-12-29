USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `system_settings` (
  `id` TINYINT UNSIGNED NOT NULL,
  `resort_email` VARCHAR(180) NOT NULL DEFAULT 'trogonsperchsiargao@gmail.com',
  `resort_phone` VARCHAR(30) NOT NULL DEFAULT '+63 915 122 8619',
  `resort_address` VARCHAR(255) NOT NULL DEFAULT '1 Purok Barangay Pacifico, Siargao, San Isidro, Philippines, 8420',
  `booking_hold_minutes` SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  `food_vat_basis_points` SMALLINT UNSIGNED NOT NULL DEFAULT 1200,
  `food_service_basis_points` SMALLINT UNSIGNED NOT NULL DEFAULT 600,
  `gcash_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `card_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_reservations` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_food_orders` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_guest_messages` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_contact_inquiries` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_by` INT UNSIGNED NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_system_settings_updated_by`
    FOREIGN KEY (`updated_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `system_settings` (`id`)
VALUES (1)
ON DUPLICATE KEY UPDATE `id` = VALUES(`id`);
