USE `trogons_perch_db`;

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
