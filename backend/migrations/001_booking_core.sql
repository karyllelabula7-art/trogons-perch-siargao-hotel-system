-- Additive booking schema for trogons_perch_db.
-- Run after backend/database.sql. This migration does not add or modify
-- accommodation records; import verified property inventory separately.

USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `accommodation_types` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(100) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `description` TEXT NULL,
  `max_guests` SMALLINT UNSIGNED NOT NULL,
  `cover_image` VARCHAR(255) NULL,
  `status` ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_accommodation_types_slug` (`slug`),
  KEY `idx_accommodation_types_status` (`status`)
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

-- Each row is the authoritative rate for one accommodation type and stay night.
CREATE TABLE IF NOT EXISTS `nightly_rates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `accommodation_type_id` INT UNSIGNED NOT NULL,
  `stay_date` DATE NOT NULL,
  `amount_pesos` BIGINT UNSIGNED NOT NULL,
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
  `accommodation_type_id` INT UNSIGNED NOT NULL,
  `unit_id` INT UNSIGNED NOT NULL,
  `room_name_snapshot` VARCHAR(160) NOT NULL,
  `unit_code_snapshot` VARCHAR(80) NOT NULL,
  `guest_first_name` VARCHAR(80) NOT NULL,
  `guest_last_name` VARCHAR(80) NOT NULL,
  `guest_email` VARCHAR(180) NOT NULL,
  `guest_phone` VARCHAR(30) NULL,
  `check_in` DATE NOT NULL,
  `check_out` DATE NOT NULL,
  `adult_count` SMALLINT UNSIGNED NOT NULL,
  `child_count` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `currency` CHAR(3) NOT NULL DEFAULT 'PHP',
  `nightly_subtotal_pesos` BIGINT UNSIGNED NOT NULL,
  `additional_charges_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `total_pesos` BIGINT UNSIGNED NOT NULL,
  `status` ENUM(
    'pending_payment','confirmed','checked_in','completed','cancelled','expired'
  ) NOT NULL DEFAULT 'pending_payment',
  `hold_expires_at` DATETIME NULL,
  `special_requests` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reservations_reference` (`booking_reference`),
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
  CONSTRAINT `chk_reservations_guest_count` CHECK (`adult_count` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Immutable per-night amount snapshot used to reproduce the reservation total.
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

-- Payments and refunds are separate ledger entries; revenue is verified
-- payments minus verified refunds. No card credentials are stored here.
CREATE TABLE IF NOT EXISTS `payments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reservation_id` BIGINT UNSIGNED NOT NULL,
  `entry_type` ENUM('payment','refund') NOT NULL,
  `method` VARCHAR(40) NOT NULL,
  `amount_pesos` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('pending','verified','failed') NOT NULL DEFAULT 'pending',
  `external_reference` VARCHAR(160) NULL,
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
