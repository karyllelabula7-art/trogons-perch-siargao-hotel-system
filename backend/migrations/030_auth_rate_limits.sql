USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `auth_rate_limits` (
  `scope` VARCHAR(32) NOT NULL,
  `key_hash` CHAR(64) NOT NULL,
  `window_started_at` DATETIME NOT NULL,
  `attempt_count` INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`scope`, `key_hash`),
  KEY `idx_auth_rate_limits_window` (`window_started_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
