USE `trogons_perch_db`;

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
