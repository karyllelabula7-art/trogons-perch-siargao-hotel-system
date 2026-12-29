USE `trogons_perch_db`;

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
