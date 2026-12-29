USE `trogons_perch_db`;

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
