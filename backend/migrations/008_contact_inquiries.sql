USE `trogons_perch_db`;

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

INSERT INTO `menu_catalog_items` (`category`, `name`, `display_price`, `is_active`)
SELECT 'pizza_addons', item.name, item.display_price, 1
FROM (
  SELECT 'Chorizo' AS name, 'PHP 130' AS display_price
  UNION ALL SELECT 'Prosciutto Ham', 'PHP 90'
  UNION ALL SELECT 'Bacon', 'PHP 120'
  UNION ALL SELECT 'Red Bell Pepper', 'PHP 50'
  UNION ALL SELECT 'Onion', 'PHP 50'
  UNION ALL SELECT 'Mushroom', 'PHP 60'
  UNION ALL SELECT 'Arugula', 'PHP 50'
  UNION ALL SELECT 'Parmesan', 'PHP 80'
  UNION ALL SELECT 'Mozzarella', 'PHP 120'
  UNION ALL SELECT 'Blue Cheese', 'PHP 60'
  UNION ALL SELECT 'Gouda', 'PHP 140'
  UNION ALL SELECT 'Truffle', 'PHP 50'
  UNION ALL SELECT 'Pineapple', 'PHP 60'
  UNION ALL SELECT 'Basil', 'PHP 40'
) AS item
WHERE NOT EXISTS (
  SELECT 1 FROM `menu_catalog_items` AS existing
  WHERE existing.`category` = 'pizza_addons' AND existing.`name` = item.name
);
