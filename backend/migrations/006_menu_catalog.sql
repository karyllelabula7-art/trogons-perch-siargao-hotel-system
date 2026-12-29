USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `menu_catalog_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category` VARCHAR(64) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `description` VARCHAR(1000) NULL,
  `display_price` VARCHAR(40) NOT NULL,
  `image_key` VARCHAR(120) NULL,
  `tag` VARCHAR(40) NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_menu_catalog_active_category` (`is_active`, `category`, `id`),
  UNIQUE KEY `uq_menu_catalog_item_identity` (`category`, `name`, `display_price`, `order_option`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
