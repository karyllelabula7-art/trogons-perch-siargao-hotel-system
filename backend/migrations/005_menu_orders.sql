USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `menu_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_reference` VARCHAR(32) NOT NULL,
  `user_id` INT UNSIGNED NOT NULL,
  `customer_note` VARCHAR(1000) NULL,
  `status` ENUM(
    'pending_confirmation','confirmed','preparing','ready','completed','cancelled'
  ) NOT NULL DEFAULT 'pending_confirmation',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_menu_orders_reference` (`order_reference`),
  KEY `idx_menu_orders_user_date` (`user_id`,`created_at`),
  KEY `idx_menu_orders_status_date` (`status`,`created_at`),
  CONSTRAINT `fk_menu_orders_user`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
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
