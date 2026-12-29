-- Trogon's Perch full backend schema.
-- Import in phpMyAdmin or MySQL after selecting no database.
-- Includes public gallery/menu content, six published room types, one active unit per type,
-- and nightly rates for the current date through the next 365 days. No admin account or bookings.

CREATE DATABASE IF NOT EXISTS `trogons_perch_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `first_name` VARCHAR(80) NOT NULL,
  `last_name` VARCHAR(80) NOT NULL,
  `email` VARCHAR(180) NOT NULL,
  `profile_image_url` VARCHAR(2048) NULL DEFAULT NULL,
  `profile_cover_image_url` VARCHAR(2048) NULL DEFAULT NULL,
  `email_verified_at` DATETIME NULL DEFAULT NULL,
  `phone` VARCHAR(30) NULL DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('guest','admin') NOT NULL DEFAULT 'guest',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `guest_preferences` (
  `user_id` INT UNSIGNED NOT NULL,
  `email_booking_updates` TINYINT(1) NOT NULL DEFAULT 1,
  `email_offers` TINYINT(1) NOT NULL DEFAULT 0,
  `sms_alerts` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_guest_preferences_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS `remember_tokens` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `selector` CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `token_hash` CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_used_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_remember_tokens_selector` (`selector`),
  KEY `idx_remember_tokens_user_expiry` (`user_id`, `expires_at`),
  CONSTRAINT `fk_remember_tokens_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `experience_offerings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `category` VARCHAR(60) NOT NULL,
  `description` VARCHAR(1500) NOT NULL,
  `duration` VARCHAR(80) NOT NULL,
  `price_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `image_path` VARCHAR(255) NULL,
  `status` ENUM('active','inactive') NOT NULL DEFAULT 'active',
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_experience_offerings_public` (`status`,`sort_order`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gallery_media` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(120) NOT NULL,
  `alt_text` VARCHAR(255) NOT NULL,
  `category` VARCHAR(40) NOT NULL,
  `image_path` VARCHAR(255) NOT NULL,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_gallery_media_public` (`is_published`,`sort_order`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Private Surf Lessons', 'Surfing',
  'Take a private surf lesson shaped around your experience level and the day''s conditions. It''s a chance to learn at your own pace and spend more time on the water.',
  'Confirm with resort', 0, 'assets/images/s1.jpg', 10
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Private Surf Lessons');
INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Sunset Outrigging', 'Ocean',
  'Take in Siargao''s coastline from an outrigger as the day winds down. A simple way to enjoy the ocean and the island''s evening scenery.',
  'Confirm with resort', 0, 'assets/images/view2.jpg', 20
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Sunset Outrigging');
INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Lagoon Exploration', 'Island',
  'Slow down and explore Siargao''s lagoon scenery from a different perspective. Ask our team about the route and outing details available during your stay.',
  'Confirm with resort', 0, 'assets/images/image3.jpg', 30
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Lagoon Exploration');
INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Filipino Culinary', 'Dining',
  'Discover Filipino flavors and island cooking traditions through a food-focused experience. Ask our team about the current menu and options for your visit.',
  'Confirm with resort', 0, 'assets/images/p1.jpg', 40
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Filipino Culinary');

INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Infinity Pool at Sunset', 'Infinity pool at sunset', 'Property', 'assets/images/t4.jpg', 10
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/t4.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Resort Restaurant', 'Trogon''s Perch restaurant', 'Dining', 'assets/images/t1.jpg', 20
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/t1.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Oceanfront Room', 'Oceanfront room', 'Rooms', 'assets/images/r1.jpg', 30
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/r1.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Bedroom Interior', 'Bedroom interior', 'Rooms', 'assets/images/r2.jpg', 40
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/r2.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Grilled Fish', 'Grilled fish dish', 'Dining', 'assets/images/f6.jpg', 50
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/f6.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Gourmet Burrata', 'Gourmet burrata dish', 'Dining', 'assets/images/f5.jpg', 60
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/f5.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Oceanview Gym', 'Gym with ocean view', 'Wellness', 'assets/images/g1.jpg', 70
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/g1.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Oceanview Dining', 'Oceanview dining table', 'Dining', 'assets/images/d1.jpg', 80
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/d1.jpg');

CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `code_hash` CHAR(64) NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL DEFAULT NULL,
  `attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_password_reset_tokens_code_hash` (`code_hash`),
  KEY `idx_password_reset_tokens_user_created` (`user_id`,`created_at`),
  CONSTRAINT `fk_password_reset_tokens_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `accommodation_types` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(100) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `description` TEXT NULL,
  `max_guests` SMALLINT UNSIGNED NOT NULL,
  `cover_image` VARCHAR(255) NULL,
  `display_on_home` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_accommodation_types_slug` (`slug`),
  KEY `idx_accommodation_types_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `guest_favorites` (
  `user_id` INT UNSIGNED NOT NULL,
  `accommodation_type_id` INT UNSIGNED NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `accommodation_type_id`),
  KEY `idx_guest_favorites_type` (`accommodation_type_id`),
  CONSTRAINT `fk_guest_favorites_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_guest_favorites_accommodation`
    FOREIGN KEY (`accommodation_type_id`) REFERENCES `accommodation_types` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `accommodation_units` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `accommodation_type_id` INT UNSIGNED NOT NULL,
  `unit_code` VARCHAR(80) NOT NULL,
  `status` ENUM('active','maintenance','inactive') NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_accommodation_units_code` (`unit_code`),
  KEY `idx_accommodation_units_type_status` (`accommodation_type_id`,`status`),
  CONSTRAINT `fk_accommodation_units_type`
    FOREIGN KEY (`accommodation_type_id`) REFERENCES `accommodation_types` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `nightly_rates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `accommodation_type_id` INT UNSIGNED NOT NULL,
  `stay_date` DATE NOT NULL,
  `amount_pesos` BIGINT UNSIGNED NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_nightly_rate_type_date` (`accommodation_type_id`,`stay_date`),
  CONSTRAINT `fk_nightly_rates_type`
    FOREIGN KEY (`accommodation_type_id`) REFERENCES `accommodation_types` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `availability_blocks` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `unit_id` INT UNSIGNED NOT NULL,
  `starts_on` DATE NOT NULL,
  `ends_on` DATE NOT NULL,
  `block_type` ENUM('maintenance','owner_hold','other') NOT NULL,
  `reason` VARCHAR(500) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` INT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_availability_blocks_unit_dates` (`unit_id`,`starts_on`,`ends_on`),
  CONSTRAINT `fk_availability_blocks_unit`
    FOREIGN KEY (`unit_id`) REFERENCES `accommodation_units` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_availability_blocks_user`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reservations` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `booking_reference` VARCHAR(32) NOT NULL,
  `user_id` INT UNSIGNED NULL,
  `booking_channel` ENUM('online','front_desk') NOT NULL DEFAULT 'online',
  `accommodation_type_id` INT UNSIGNED NOT NULL,
  `unit_id` INT UNSIGNED NOT NULL,
  `room_name_snapshot` VARCHAR(160) NOT NULL,
  `unit_code_snapshot` VARCHAR(80) NOT NULL,
  `guest_first_name` VARCHAR(80) NOT NULL,
  `guest_last_name` VARCHAR(80) NOT NULL,
  `guest_email` VARCHAR(180) NOT NULL,
  `guest_phone` VARCHAR(30) NULL,
  `guest_country` VARCHAR(80) NULL,
  `guest_date_of_birth` DATE NULL,
  `check_in` DATE NOT NULL,
  `check_out` DATE NOT NULL,
  `check_in_time` TIME NOT NULL DEFAULT '14:00:00',
  `check_out_time` TIME NOT NULL DEFAULT '11:00:00',
  `actual_check_out` DATE NULL,
  `actual_check_out_time` TIME NULL,
  `adult_count` SMALLINT UNSIGNED NOT NULL,
  `child_count` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `currency` CHAR(3) NOT NULL DEFAULT 'PHP',
  `nightly_subtotal_pesos` BIGINT UNSIGNED NOT NULL,
  `additional_charges_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `airport_transfer` TINYINT(1) NOT NULL DEFAULT 0,
  `airport_transfer_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `eco_levy_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `total_pesos` BIGINT UNSIGNED NOT NULL,
  `status` ENUM(
    'pending_payment','pending_confirmation','confirmed','checked_in','completed','cancelled','expired'
  ) NOT NULL DEFAULT 'pending_payment',
  `hold_expires_at` DATETIME NULL,
  `special_requests` TEXT NULL,
  `terms_accepted_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reservations_reference` (`booking_reference`),
  KEY `idx_reservations_booking_channel` (`booking_channel`),
  KEY `idx_reservations_unit_dates_status` (`unit_id`,`check_in`,`check_out`,`status`),
  KEY `idx_reservations_user_dates` (`user_id`,`check_in`,`status`),
  KEY `idx_reservations_status_hold` (`status`,`hold_expires_at`),
  CONSTRAINT `fk_reservations_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_reservations_type`
    FOREIGN KEY (`accommodation_type_id`) REFERENCES `accommodation_types` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_reservations_unit`
    FOREIGN KEY (`unit_id`) REFERENCES `accommodation_units` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `chk_reservations_date_range` CHECK (`check_out` > `check_in`),
  CONSTRAINT `chk_reservations_actual_checkout` CHECK (
    (`actual_check_out` IS NULL AND `actual_check_out_time` IS NULL) OR
    (`actual_check_out` IS NOT NULL AND `actual_check_out` > `check_in`
      AND `actual_check_out` < `check_out` AND `actual_check_out_time` IS NOT NULL)
  ),
  CONSTRAINT `chk_reservations_guest_count` CHECK (`adult_count` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reservation_nights` (
  `reservation_id` BIGINT UNSIGNED NOT NULL,
  `stay_date` DATE NOT NULL,
  `amount_pesos` BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (`reservation_id`,`stay_date`),
  CONSTRAINT `fk_reservation_nights_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `reservation_status_history` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reservation_id` BIGINT UNSIGNED NOT NULL,
  `from_status` VARCHAR(32) NULL,
  `to_status` VARCHAR(32) NOT NULL,
  `changed_by` INT UNSIGNED NULL,
  `reason` VARCHAR(500) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_reservation_status_history_reservation` (`reservation_id`,`created_at`),
  CONSTRAINT `fk_reservation_status_history_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_reservation_status_history_user`
    FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `menu_catalog_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `description` VARCHAR(1000) NULL,
  `display_price` VARCHAR(40) NOT NULL,
  `order_option` VARCHAR(80) NOT NULL DEFAULT '',
  `image_key` VARCHAR(120) NULL,
  `tag` VARCHAR(40) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_menu_catalog_active_category` (`is_active`, `category`, `id`),
  UNIQUE KEY `uq_menu_catalog_item_identity` (`category`, `name`, `display_price`, `order_option`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `menu_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_reference` VARCHAR(32) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `reservation_id` BIGINT UNSIGNED NULL,
  `customer_note` VARCHAR(1000) NULL,
  `fulfillment_type` ENUM('resort','delivery') NOT NULL DEFAULT 'resort',
  `delivery_address` VARCHAR(500) NULL,
  `delivery_zone` VARCHAR(40) NULL,
  `delivery_fee_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `payment_method` ENUM('gcash','card','cash_on_delivery') NOT NULL DEFAULT 'gcash',
  `payment_provider` ENUM('paymongo','xendit','demo') NULL,
  `subtotal_pesos` BIGINT UNSIGNED NULL,
  `vat_pesos` BIGINT UNSIGNED NULL,
  `service_charge_pesos` BIGINT UNSIGNED NULL,
  `total_pesos` BIGINT UNSIGNED NULL,
  `status` ENUM(
    'pending_payment','paid','pending_confirmation','confirmed','preparing','ready','completed','cancelled'
  ) NOT NULL DEFAULT 'pending_payment',
  `payment_status` ENUM('pending','verified','failed') NULL,
  `payment_note` VARCHAR(500) NULL,
  `payment_reference` VARCHAR(160) NULL,
  `checkout_url` VARCHAR(500) NULL,
  `paid_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_menu_orders_reference` (`order_reference`),
  UNIQUE KEY `uq_menu_orders_payment_reference` (`payment_reference`),
  KEY `idx_menu_orders_user_date` (`user_id`,`created_at`),
  KEY `idx_menu_orders_status_date` (`status`,`created_at`),
  KEY `idx_menu_orders_reservation` (`reservation_id`),
  CONSTRAINT `fk_menu_orders_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_menu_orders_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `menu_order_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `menu_order_id` BIGINT UNSIGNED NOT NULL,
  `item_name` VARCHAR(160) NOT NULL,
  `category` VARCHAR(100) NOT NULL,
  `item_option` VARCHAR(80) NULL,
  `display_price` VARCHAR(40) NOT NULL,
  `quantity` SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_menu_order_items_order` (`menu_order_id`,`id`),
  CONSTRAINT `fk_menu_order_items_order`
    FOREIGN KEY (`menu_order_id`) REFERENCES `menu_orders` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `transaction_messages` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `reservation_id` BIGINT UNSIGNED NULL,
  `menu_order_id` BIGINT UNSIGNED NULL,
  `sender_user_id` INT UNSIGNED NULL,
  `sender_role` ENUM('guest','admin') NOT NULL,
  `message` VARCHAR(2000) NOT NULL,
  `read_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_transaction_messages_reservation` (`reservation_id`,`id`),
  KEY `idx_transaction_messages_menu_order` (`menu_order_id`,`id`),
  KEY `idx_transaction_messages_user_unread` (`user_id`,`sender_role`,`read_at`,`id`),
  KEY `idx_transaction_messages_inbox_unread` (`sender_role`,`read_at`,`id`),
  CONSTRAINT `fk_transaction_messages_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_transaction_messages_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_transaction_messages_menu_order`
    FOREIGN KEY (`menu_order_id`) REFERENCES `menu_orders` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT `fk_transaction_messages_sender`
    FOREIGN KEY (`sender_user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `chk_transaction_messages_single_transaction`
    CHECK (
      (`reservation_id` IS NOT NULL AND `menu_order_id` IS NULL) OR
      (`reservation_id` IS NULL AND `menu_order_id` IS NOT NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `menu_order_refunds` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `menu_order_id` BIGINT UNSIGNED NOT NULL,
  `method` VARCHAR(40) NOT NULL,
  `amount_pesos` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('pending','verified','failed') NOT NULL DEFAULT 'pending',
  `external_reference` VARCHAR(160) NULL,
  `note` VARCHAR(500) NOT NULL,
  `recorded_by` INT UNSIGNED NULL,
  `verified_by` INT UNSIGNED NULL,
  `verified_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_menu_order_refunds_order_status` (`menu_order_id`,`status`),
  KEY `idx_menu_order_refunds_verified_at` (`status`,`verified_at`),
  CONSTRAINT `fk_menu_order_refunds_order`
    FOREIGN KEY (`menu_order_id`) REFERENCES `menu_orders` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_menu_order_refunds_recorded_by`
    FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_menu_order_refunds_verified_by`
    FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `chk_menu_order_refunds_amount` CHECK (`amount_pesos` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reservation_id` BIGINT UNSIGNED NOT NULL,
  `entry_type` ENUM('payment','refund') NOT NULL,
  `method` VARCHAR(40) NOT NULL,
  `amount_pesos` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('pending','verified','failed') NOT NULL DEFAULT 'pending',
  `external_reference` VARCHAR(160) NULL,
  `checkout_url` VARCHAR(2048) NULL,
  `note` VARCHAR(500) NULL,
  `recorded_by` INT UNSIGNED NULL,
  `verified_by` INT UNSIGNED NULL,
  `verified_at` DATETIME NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_payments_reservation_status` (`reservation_id`,`status`,`entry_type`),
  KEY `idx_payments_verified_at` (`status`,`verified_at`),
  CONSTRAINT `fk_payments_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_payments_recorded_by`
    FOREIGN KEY (`recorded_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_payments_verified_by`
    FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `chk_payments_amount` CHECK (`amount_pesos` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_auth_identities` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id` INT UNSIGNED NOT NULL,
  `provider` VARCHAR(40) NOT NULL,
  `provider_uid` VARCHAR(128) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_auth_identity_provider_uid` (`provider`,`provider_uid`),
  KEY `idx_auth_identity_user` (`user_id`),
  CONSTRAINT `fk_auth_identity_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `contact_inquiries` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(254) NOT NULL,
  `phone` VARCHAR(30) NULL,
  `subject` VARCHAR(80) NOT NULL,
  `message` TEXT NOT NULL,
  `status` ENUM('new','in_progress','responded','closed') NOT NULL DEFAULT 'new',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_contact_inquiries_status_created` (`status`,`created_at`),
  KEY `idx_contact_inquiries_email_created` (`email`,`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_log` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `actor_user_id` INT UNSIGNED NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(80) NOT NULL,
  `entity_id` VARCHAR(80) NOT NULL,
  `details_json` JSON NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_log_entity` (`entity_type`,`entity_id`,`created_at`),
  KEY `idx_audit_log_actor` (`actor_user_id`,`created_at`),
  CONSTRAINT `fk_audit_log_user`
    FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `menu_catalog_items` (`category`, `name`, `display_price`, `is_active`) VALUES
  ('breakfast','Bacon Benedict Eggs','₱390',1),
  ('breakfast','Salmon Benedict Eggs','PHP 590',1),
  ('breakfast','Spinach Benedict Eggs','PHP 360',1),
  ('breakfast','Fish Rice Bowl','PHP 350',1),
  ('breakfast','Chorizo Rice Bowl','PHP 360',1),
  ('breakfast','Trogon''s Tapsilog','PHP 330',1),
  ('breakfast','Bacon Omelette','PHP 420',1),
  ('breakfast','Salmon Omelette','PHP 600',1),
  ('breakfast','Veggie Omelette','PHP 340',1),
  ('breakfast','English Breakfast','PHP 520',1),
  ('breakfast','Pancakes with Fruits','PHP 300',1),
  ('breakfast','Ham & Cheese Pancakes','PHP 330',1),
  ('breakfast','Yogurt & Tropical Fruits with Granola','PHP 360',1),
  ('breakfast','Ham & Cheese Truffle','PHP 510',1),
  ('breakfast','Tropical Fruit Platter','PHP 320',1),
  ('pizza','The Veggie One','PHP 530',1),
  ('pizza','From Asturias','PHP 560',1),
  ('pizza','Hawaiian','PHP 570',1),
  ('pizza','Four Cheese','PHP 600',1),
  ('pizza','Horizon','PHP 580',1),
  ('pizza','Margherita','PHP 440',1),
  ('pizza','Tartufata','PHP 610',1),
  ('pizza','Strati','PHP 730',1),
  ('specials','Seafood Platter','₱2,900',1),
  ('specials','Glazed Pork Ribs','PHP 790',1),
  ('specials','Prawn Cocktail Salad','PHP 640',1),
  ('specials','Octopus Carpaccio','PHP 550',1),
  ('specials','Fish Tacos','PHP 530',1),
  ('crudos','Tuna Carpaccio','PHP 520',1),
  ('crudos','Ceviche “Kinilaw”','₱395',1),
  ('crudos','Beef Carpaccio','PHP 790',1),
  ('crudos','Salmon Tartare','PHP 660',1),
  ('crudos','Tuna Kimchi Toast','PHP 520',1),
  ('crudos','Steak Tartare · 160 g','₱1,050',1),
  ('salads','Organic Arugula Salad','PHP 440',1),
  ('salads','Burrata Salad','PHP 820',1),
  ('salads','Pineapple Chicken Salad','PHP 550',1),
  ('salads','“Horiatiki” Greek Salad','₱430',1),
  ('salads','Smoked Salmon Salad','PHP 580',1),
  ('mains','Beef Noodle Soup','PHP 560',1),
  ('mains','Cauliflower Curry','PHP 540',1),
  ('mains','Grilled Squid','PHP 510',1),
  ('mains','Trogon''s Fritter Platter','₱1,030',1),
  ('mains','Salmon Fillet','PHP 960',1),
  ('mains','Catch of the Day','PHP 530',1),
  ('mains','Pacifico Tuna','PHP 550',1),
  ('mains','Garlic Lobster · 350 g','₱990',1),
  ('mains','Slow-Cooked Pork Belly','PHP 540',1),
  ('mains','Roasted Chicken','PHP 530',1),
  ('pasta','Carbonara Pasta','PHP 660',1),
  ('pasta','Seafood Pasta','PHP 640',1),
  ('desserts','Chocolate Cake','PHP 330',1),
  ('desserts','Crema Catalana','PHP 290',1),
  ('desserts','Mango Float','PHP 290',1),
  ('desserts','Trogon''s Cheesecake','PHP 330',1),
  ('pizza_addons','Chorizo','PHP 130',1),
  ('pizza_addons','Prosciutto Ham','PHP 90',1),
  ('pizza_addons','Bacon','PHP 120',1),
  ('pizza_addons','Red Bell Pepper','PHP 50',1),
  ('pizza_addons','Onion','PHP 50',1),
  ('pizza_addons','Mushroom','PHP 60',1),
  ('pizza_addons','Arugula','PHP 50',1),
  ('pizza_addons','Parmesan','PHP 80',1),
  ('pizza_addons','Mozzarella','PHP 120',1),
  ('pizza_addons','Blue Cheese','PHP 60',1),
  ('pizza_addons','Gouda','PHP 140',1),
  ('pizza_addons','Truffle','PHP 50',1),
  ('pizza_addons','Pineapple','PHP 60',1),
  ('pizza_addons','Basil','PHP 40',1);

INSERT IGNORE INTO `menu_catalog_items`
  (`category`,`name`,`description`,`display_price`,`order_option`,`tag`,`is_active`)
VALUES
  ('specials','Rockefeller Oysters',NULL,'PHP 360','₱360',NULL,1),
  ('specials','Rockefeller Oysters',NULL,'PHP 690','₱690',NULL,1),
  ('drinks_fruit_shake','Mango',NULL,'PHP 260','','Best Seller',1),
  ('drinks_fruit_shake','Pineapple, Watermelon, Banana',NULL,'PHP 240','',NULL,1),
  ('drinks_fruit_juice','Mango',NULL,'PHP 230','','Best Seller',1),
  ('drinks_fruit_juice','Orange',NULL,'PHP 280','',NULL,1),
  ('drinks_fruit_juice','Pineapple',NULL,'PHP 220','',NULL,1),
  ('drinks_fruit_juice','Watermelon',NULL,'PHP 200','',NULL,1),
  ('drinks_fruit_juice','Cucumber Lemon Cooler',NULL,'PHP 150','',NULL,1),
  ('drinks_fruit_juice','Calamansi',NULL,'PHP 120','',NULL,1),
  ('drinks_coffee_tea','Brewed Coffee',NULL,'PHP 120','',NULL,1),
  ('drinks_coffee_tea','Single Espresso',NULL,'PHP 120','',NULL,1),
  ('drinks_coffee_tea','Double Espresso',NULL,'PHP 160','',NULL,1),
  ('drinks_coffee_tea','Americano',NULL,'PHP 160','',NULL,1),
  ('drinks_coffee_tea','Cappuccino',NULL,'PHP 180','',NULL,1),
  ('drinks_coffee_tea','Spanish Latte',NULL,'PHP 180','','Best Seller',1),
  ('drinks_coffee_tea','Caffe Latte',NULL,'PHP 180','','Best Seller',1),
  ('drinks_coffee_tea','Ginger Tea',NULL,'PHP 160','',NULL,1),
  ('drinks_coffee_tea','Iced Lemon Tea',NULL,'PHP 120','',NULL,1),
  ('drinks_water_soda','Bottled Water',NULL,'PHP 100','',NULL,1),
  ('drinks_water_soda','Soda Water',NULL,'PHP 120','',NULL,1),
  ('drinks_water_soda','Coke, Coke Zero, Sprite',NULL,'PHP 130','',NULL,1),
  ('drinks_add_ons','Extra Shot',NULL,'PHP 100','',NULL,1),
  ('drinks_add_ons','Oat Milk',NULL,'PHP 20','',NULL,1),
  ('drinks_add_ons','Full Cream Milk',NULL,'PHP 20','',NULL,1),
  ('drinks_add_ons','Soya Milk',NULL,'PHP 20','',NULL,1),
  ('drinks_classic_cocktails','Amaretto Sour','Amaretto, lemon, sugar, egg white','PHP 270','',NULL,1),
  ('drinks_classic_cocktails','Sangria','Red wine, brandy, sugar, triple sec, pomegranate','PHP 320','',NULL,1),
  ('drinks_classic_cocktails','Negroni','London dry gin, Campari, sweet vermouth','PHP 350','',NULL,1),
  ('drinks_classic_cocktails','Espresso Martini','Vodka, Kahlúa, coffee, sugar','PHP 280','',NULL,1),
  ('drinks_classic_cocktails','Margarita','Tequila, lemon, sugar, triple sec','PHP 270','',NULL,1),
  ('drinks_signature_cocktails','Embrace of the Sun','Tequila, Morin Elderflower, orange, mango, pomegranate','PHP 320','',NULL,1),
  ('drinks_signature_cocktails','Coco Mojito','Coconut rum, lime juice, lemon, mint leaves, soda','PHP 280','','Best Seller',1),
  ('drinks_signature_cocktails','Hang 10','Rum, gin, tequila, vodka, whisky, brandy, orange liqueur, pineapple, pomegranate','PHP 300','',NULL,1),
  ('drinks_signature_cocktails','Strawberry Mango Basil Daiquiri','White rum, Monin strawberry, mango, basil, lemon, sugar','PHP 350','Glass',NULL,1),
  ('drinks_signature_cocktails','Strawberry Mango Basil Daiquiri','White rum, Monin strawberry, mango, basil, lemon, sugar','PHP 850','Carafe',NULL,1),
  ('drinks_beer','San Miguel Pilsen',NULL,'PHP 120','',NULL,1),
  ('drinks_beer','San Miguel Light',NULL,'PHP 120','',NULL,1),
  ('drinks_beer','San Miguel Apple',NULL,'PHP 120','',NULL,1),
  ('drinks_beer','Red Horse',NULL,'PHP 120','',NULL,1),
  ('drinks_beer','Corona',NULL,'PHP 150','',NULL,1),
  ('drinks_beer','Engkanto Lager',NULL,'PHP 190','','Best Seller',1),
  ('drinks_beer','Engkanto Honey Ale',NULL,'PHP 220','','Best Seller',1),
  ('drinks_beer','Engkanto Double IPA',NULL,'PHP 280','',NULL,1),
  ('drinks_mocktails','Cranberry Sangria','Cranberry, orange, pineapple, lime, soda','PHP 230','',NULL,1),
  ('drinks_mocktails','Fruit Sunrise','Monin guava, orange, pineapple, pomegranate','PHP 230','',NULL,1),
  ('wines_red_wine','19 Crimes Cabernet Sauvignon (2022)',NULL,'PHP 290','Glass','Australia',1),
  ('wines_red_wine','19 Crimes Cabernet Sauvignon (2022)',NULL,'PHP 1320','Bottle','Australia',1),
  ('wines_red_wine','Marqués de Riscal Reserva Rioja (2022)',NULL,'PHP 1980','Bottle','Spain',1),
  ('wines_red_wine','Bread & Butter Napa Valley Cabernet Sauvignon (2022)',NULL,'PHP 2140','Bottle','USA',1),
  ('wines_red_wine','Pasquier Desvignes Châteauneuf-du-Pape (2020)',NULL,'PHP 3280','Bottle','France',1),
  ('wines_red_wine','Château Soussans Margaux (2021)',NULL,'PHP 4600','Bottle','France',1),
  ('wines_white_wine','Jacobs Creek Chardonnay (2022)',NULL,'PHP 290','Glass','Australia',1),
  ('wines_white_wine','Jacobs Creek Chardonnay (2022)',NULL,'PHP 1320','Bottle','Australia',1),
  ('wines_white_wine','Marqués de Riscal Verdejo, Rueda (2023)',NULL,'PHP 1440','Bottle','Spain',1),
  ('wines_white_wine','M. Chapoutier Côtes du Rhône Grenache Blanc, Viognier & Rousanne (2022)',NULL,'PHP 1560','Bottle','France',1),
  ('wines_white_wine','Le Grand Noir Sauvignon Blanc (2021)',NULL,'PHP 1590','Bottle','France',1),
  ('wines_white_wine','Saint Vicar''s Choice Sauvignon Blanc (2023)',NULL,'PHP 1800','Bottle','New Zealand',1),
  ('wines_sparkling_wine','Martini Prosecco Spumante',NULL,'PHP 1800','Bottle','Italy',1),
  ('wines_rose','Bistro Pays d''Oc Rosé',NULL,'PHP 1400','Bottle','France',1),
  ('premium_cuts','Australian Tomahawk · 1.2 kg','Premium Australian beef · Good for three · Includes two side dishes · 60-minute cooking time','PHP 7500','',NULL,1),
  ('premium_cuts','Wagyu Kitayama Rib Eye G6 · 250 g','Premium Philippine Wagyu Grade 6 · Served with any side dish','PHP 3000','',NULL,1),
  ('premium_cuts','F1 Japanese Rib Eye · 250 g','Premium Japanese Wagyu · Served with any side dish','PHP 3000','',NULL,1),
  ('premium_cuts','Wagyu Zabuton Gold Rib Eye · 250 g','Premium Japanese-Australian crossbred Wagyu · Served with any side dish','PHP 2900','',NULL,1),
  ('premium_cuts','Wagyu Kitayama Striploin G6 · 250 g','Premium Philippine Wagyu Grade 6 · Served with any side dish','PHP 2800','',NULL,1),
  ('premium_cuts','US Ebony Striploin · 250 g','Premium American beef · Served with any side dish','PHP 1500','',NULL,1),
  ('premium_sides','Potato Wedges',NULL,'PHP 260','',NULL,1),
  ('premium_sides','Grilled Vegetables',NULL,'PHP 220','',NULL,1),
  ('premium_sides','Truffled Mash Potato',NULL,'PHP 250','',NULL,1),
  ('premium_sides','Organic Garlic Spinach','Sautéed organic spinach with garlic','PHP 220','',NULL,1),
  ('premium_sides','Sourdough Bread','Served with EVOO and balsamic vinegar','PHP 160','',NULL,1),
  ('premium_sides','Plain Rice',NULL,'PHP 90','',NULL,1),
  ('premium_sides','Garlic Rice',NULL,'PHP 110','',NULL,1);

UPDATE `menu_catalog_items`
SET `image_key` = CASE
  WHEN `category` = 'breakfast' AND `name` = 'Bacon Benedict Eggs' THEN 'breakfast-bacon-benedict'
  WHEN `category` = 'breakfast' AND `name` = 'Salmon Benedict Eggs' THEN 'breakfast-salmon-benedict'
  WHEN `category` = 'breakfast' AND `name` = 'Spinach Benedict Eggs' THEN 'breakfast-spinach-benedict'
  WHEN `category` = 'breakfast' AND `name` = 'Fish Rice Bowl' THEN 'breakfast-fish-rice'
  WHEN `category` = 'breakfast' AND `name` = 'Chorizo Rice Bowl' THEN 'breakfast-chorizo-rice'
  WHEN `category` = 'breakfast' AND `name` = 'Trogon''s Tapsilog' THEN 'breakfast-tapsilog'
  WHEN `category` = 'breakfast' AND `name` = 'Bacon Omelette' THEN 'breakfast-bacon-omelette'
  WHEN `category` = 'breakfast' AND `name` = 'Salmon Omelette' THEN 'breakfast-salmon-omelette'
  WHEN `category` = 'breakfast' AND `name` = 'Veggie Omelette' THEN 'breakfast-veggie-omelette'
  WHEN `category` = 'breakfast' AND `name` = 'English Breakfast' THEN 'breakfast-english'
  WHEN `category` = 'breakfast' AND `name` = 'Pancakes with Fruits' THEN 'breakfast-pancakes'
  WHEN `category` = 'breakfast' AND `name` = 'Ham & Cheese Pancakes' THEN 'breakfast-ham-cheese-pancakes'
  WHEN `category` = 'breakfast' AND `name` = 'Yogurt & Tropical Fruits with Granola' THEN 'breakfast-yogurt-granola'
  WHEN `category` = 'breakfast' AND `name` = 'Ham & Cheese Truffle' THEN 'breakfast-ham-cheese-truffle'
  WHEN `category` = 'breakfast' AND `name` = 'Tropical Fruit Platter' THEN 'breakfast-tropical-fruit'
  WHEN `category` = 'pizza' AND `name` = 'The Veggie One' THEN 'pizza-veggie'
  WHEN `category` = 'pizza' AND `name` = 'From Asturias' THEN 'pizza-asturias'
  WHEN `category` = 'pizza' AND `name` = 'Hawaiian' THEN 'pizza-hawaiian'
  WHEN `category` = 'pizza' AND `name` = 'Four Cheese' THEN 'pizza-four-cheese'
  WHEN `category` = 'pizza' AND `name` = 'Horizon' THEN 'pizza-horizon'
  WHEN `category` = 'pizza' AND `name` = 'Margherita' THEN 'pizza-margherita'
  WHEN `category` = 'pizza' AND `name` = 'Tartufata' THEN 'pizza-tartufata'
  WHEN `category` = 'pizza' AND `name` = 'Strati' THEN 'pizza-strati'
  WHEN `category` = 'specials' AND `name` = 'Seafood Platter' THEN 'special-seafood-platter'
  WHEN `category` = 'specials' AND `name` = 'Glazed Pork Ribs' THEN 'special-glazed-pork-ribs'
  WHEN `category` = 'specials' AND `name` = 'Rockefeller Oysters' THEN 'special-rockefeller-oysters'
  WHEN `category` = 'specials' AND `name` = 'Prawn Cocktail Salad' THEN 'special-prawn-cocktail-salad'
  WHEN `category` = 'specials' AND `name` = 'Octopus Carpaccio' THEN 'special-octopus-carpaccio'
  WHEN `category` = 'specials' AND `name` = 'Fish Tacos' THEN 'special-fish-tacos'
  WHEN `category` = 'crudos' AND `name` = 'Tuna Carpaccio' THEN 'crudo-tuna-carpaccio'
  WHEN `category` = 'crudos' AND `name` LIKE 'Ceviche%Kinilaw%' THEN 'crudo-ceviche-kinilaw'
  WHEN `category` = 'crudos' AND `name` = 'Beef Carpaccio' THEN 'crudo-beef-carpaccio'
  WHEN `category` = 'crudos' AND `name` = 'Salmon Tartare' THEN 'crudo-salmon-tartare'
  WHEN `category` = 'crudos' AND `name` = 'Tuna Kimchi Toast' THEN 'crudo-tuna-kimchi-toast'
  WHEN `category` = 'crudos' AND `name` LIKE 'Steak Tartare%' THEN 'crudo-steak-tartare'
  WHEN `category` = 'salads' AND `name` = 'Organic Arugula Salad' THEN 'salad-organic-arugula'
  WHEN `category` = 'salads' AND `name` = 'Burrata Salad' THEN 'salad-burrata'
  WHEN `category` = 'salads' AND `name` = 'Pineapple Chicken Salad' THEN 'salad-pineapple-chicken'
  WHEN `category` = 'salads' AND `name` LIKE '%Horiatiki%Greek Salad' THEN 'salad-horiatiki'
  WHEN `category` = 'salads' AND `name` = 'Smoked Salmon Salad' THEN 'salad-smoked-salmon'
  WHEN `category` = 'mains' AND `name` = 'Beef Noodle Soup' THEN 'main-beef-noodle-soup'
  WHEN `category` = 'mains' AND `name` = 'Cauliflower Curry' THEN 'main-cauliflower-curry'
  WHEN `category` = 'mains' AND `name` = 'Grilled Squid' THEN 'main-grilled-squid'
  WHEN `category` = 'mains' AND `name` = 'Trogon''s Fritter Platter' THEN 'main-fritter-platter'
  WHEN `category` = 'mains' AND `name` = 'Salmon Fillet' THEN 'main-salmon-fillet'
  WHEN `category` = 'mains' AND `name` = 'Catch of the Day' THEN 'main-catch-of-day'
  WHEN `category` = 'mains' AND `name` = 'Pacifico Tuna' THEN 'main-pacifico-tuna'
  WHEN `category` = 'mains' AND `name` LIKE 'Garlic Lobster%' THEN 'main-garlic-lobster'
  WHEN `category` = 'mains' AND `name` = 'Slow-Cooked Pork Belly' THEN 'main-slow-cooked-pork-belly'
  WHEN `category` = 'mains' AND `name` = 'Roasted Chicken' THEN 'main-roasted-chicken'
  WHEN `category` = 'pasta' AND `name` = 'Carbonara Pasta' THEN 'pasta-carbonara'
  WHEN `category` = 'pasta' AND `name` = 'Seafood Pasta' THEN 'pasta-seafood'
  WHEN `category` = 'desserts' AND `name` = 'Chocolate Cake' THEN 'dessert-chocolate-cake'
  WHEN `category` = 'desserts' AND `name` = 'Crema Catalana' THEN 'dessert-crema-catalana'
  WHEN `category` = 'desserts' AND `name` = 'Mango Float' THEN 'dessert-mango-float'
  WHEN `category` = 'desserts' AND `name` = 'Trogon''s Cheesecake' THEN 'dessert-cheesecake'
  ELSE `image_key`
END
WHERE (`image_key` IS NULL OR `image_key` = '')
  AND `category` IN ('breakfast', 'pizza', 'specials', 'crudos', 'salads', 'mains', 'pasta', 'desserts');

INSERT IGNORE INTO `accommodation_types`
  (`slug`,`name`,`category`,`description`,`max_guests`,`cover_image`,`display_on_home`,`status`)
VALUES
  ('treetop-canopy-suite','Treetop Canopy Suite','Suite Sanctuary',
   'A private elevated suite surrounded by greenery, with a calm island atmosphere.',
   4,'assets/images/r1.jpg',1,'published'),
  ('oceanfront-villa','Oceanfront Villa','Private Villa',
   'A spacious villa with direct resort and ocean views for a relaxed coastal stay.',
   6,'assets/images/r2.jpg',1,'published'),
  ('forest-hideaway-loft','Forest Hideaway Loft','Garden Loft',
   'A secluded loft-style accommodation designed for guests seeking a quiet retreat.',
   4,'assets/images/r3.jpg',1,'published'),
  ('palm-breeze-cottage','Palm Breeze Cottage','Private Cottage',
   'A secluded cottage with a queen bed, shaded garden deck, and a quiet tropical setting.',
   2,'assets/images/t6.jpg',0,'published'),
  ('overlook-glamping-dome','Overlook Glamping Dome','Glamping Dome',
   'A private glamping dome with a king bed and an open view over the island canopy.',
   2,'assets/images/t4.jpg',0,'published'),
  ('forest-family-cabin','Forest Family Cabin','Family Cabin',
   'A spacious forest cabin with two queen beds and room for a relaxed family stay.',
   4,'assets/images/t8.jpg',0,'published');

INSERT IGNORE INTO `accommodation_units`
  (`accommodation_type_id`,`unit_code`,`status`)
SELECT id,'TC-101','active' FROM `accommodation_types` WHERE slug='treetop-canopy-suite';
INSERT IGNORE INTO `accommodation_units`
  (`accommodation_type_id`,`unit_code`,`status`)
SELECT id,'OV-201','active' FROM `accommodation_types` WHERE slug='oceanfront-villa';
INSERT IGNORE INTO `accommodation_units`
  (`accommodation_type_id`,`unit_code`,`status`)
SELECT id,'FH-301','active' FROM `accommodation_types` WHERE slug='forest-hideaway-loft';
INSERT IGNORE INTO `accommodation_units`
  (`accommodation_type_id`,`unit_code`,`status`)
SELECT id,'PB-401','active' FROM `accommodation_types` WHERE slug='palm-breeze-cottage';
INSERT IGNORE INTO `accommodation_units`
  (`accommodation_type_id`,`unit_code`,`status`)
SELECT id,'OG-501','active' FROM `accommodation_types` WHERE slug='overlook-glamping-dome';
INSERT IGNORE INTO `accommodation_units`
  (`accommodation_type_id`,`unit_code`,`status`)
SELECT id,'FC-601','active' FROM `accommodation_types` WHERE slug='forest-family-cabin';

INSERT INTO `nightly_rates`
  (`accommodation_type_id`,`stay_date`,`amount_pesos`)
WITH RECURSIVE `dates` (`day`) AS (
  SELECT CURDATE()
  UNION ALL
  SELECT `day` + INTERVAL 1 DAY
  FROM `dates`
  WHERE `day` < CURDATE() + INTERVAL 365 DAY
)
SELECT t.id, d.day,
  CASE t.slug
    WHEN 'treetop-canopy-suite' THEN 2500
    WHEN 'oceanfront-villa' THEN 4000
    WHEN 'forest-hideaway-loft' THEN 3000
    WHEN 'palm-breeze-cottage' THEN 3200
    WHEN 'overlook-glamping-dome' THEN 3000
    WHEN 'forest-family-cabin' THEN 4500
  END
FROM `accommodation_types` AS t
CROSS JOIN `dates` AS d
WHERE t.slug IN (
  'treetop-canopy-suite','oceanfront-villa','forest-hideaway-loft',
  'palm-breeze-cottage','overlook-glamping-dome','forest-family-cabin'
)
ON DUPLICATE KEY UPDATE `amount_pesos` = VALUES(`amount_pesos`);

CREATE TABLE IF NOT EXISTS `home_email_verification_codes` (
  `email` VARCHAR(180) NOT NULL,
  `code_hash` CHAR(64) NOT NULL,
  `attempts` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `sent_at` DATETIME NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `verified_at` DATETIME NULL,
  PRIMARY KEY (`email`),
  KEY `idx_home_email_verification_expiry` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `home_email_verification_requests` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email_hash` CHAR(64) NOT NULL,
  `ip_hash` CHAR(64) NOT NULL,
  `requested_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_home_email_request_email_time` (`email_hash`, `requested_at`),
  KEY `idx_home_email_request_ip_time` (`ip_hash`, `requested_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `auth_rate_limits` (
  `scope` VARCHAR(32) NOT NULL,
  `key_hash` CHAR(64) NOT NULL,
  `window_started_at` DATETIME NOT NULL,
  `attempt_count` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`scope`, `key_hash`),
  KEY `idx_auth_rate_limits_window` (`window_started_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
