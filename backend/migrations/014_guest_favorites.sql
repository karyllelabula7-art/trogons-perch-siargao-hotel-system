USE `trogons_perch_db`;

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
