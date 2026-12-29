USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `experience_offerings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(120) NOT NULL,
  `category` VARCHAR(60) NOT NULL,
  `description` VARCHAR(1500) NOT NULL,
  `duration` VARCHAR(80) NOT NULL,
  `price_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0,
  `image_path` VARCHAR(255) NULL,
  `status` ENUM('active','inactive') NOT NULL DEFAULT 'active',
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_experience_offerings_public` (`status`,`sort_order`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `gallery_media` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(120) NOT NULL,
  `alt_text` VARCHAR(255) NOT NULL,
  `category` VARCHAR(40) NOT NULL,
  `image_path` VARCHAR(255) NOT NULL,
  `is_published` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_gallery_media_public` (`is_published`,`sort_order`,`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Private Surf Lessons', 'Surfing',
  'Take a private surf lesson shaped around your experience level and the day''s conditions. It''s a chance to learn at your own pace and spend more time on the water.',
  'Confirm with resort', 0, 'assets/images/s1.jpg', 10
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Private Surf Lessons');
INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Sunset Outrigging', 'Ocean',
  'Take in Siargao''s coastline from an outrigger as the day winds down. A simple way to enjoy the ocean and the island''s evening scenery.',
  'Confirm with resort', 0, 'assets/images/view2.jpg', 20
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Sunset Outrigging');
INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Lagoon Exploration', 'Island',
  'Slow down and explore Siargao''s lagoon scenery from a different perspective. Ask our team about the route and outing details available during your stay.',
  'Confirm with resort', 0, 'assets/images/image3.jpg', 30
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Lagoon Exploration');
INSERT INTO `experience_offerings`
  (`name`, `category`, `description`, `duration`, `price_pesos`, `image_path`, `sort_order`)
SELECT 'Filipino Culinary', 'Dining',
  'Discover Filipino flavors and island cooking traditions through a food-focused experience. Ask our team about the current menu and options for your visit.',
  'Confirm with resort', 0, 'assets/images/p1.jpg', 40
WHERE NOT EXISTS (SELECT 1 FROM `experience_offerings` WHERE `name` = 'Filipino Culinary');

INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Infinity Pool at Sunset', 'Infinity pool at sunset', 'Property', 'assets/images/t4.jpg', 10
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/t4.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Resort Restaurant', 'Trogon''s Perch restaurant', 'Dining', 'assets/images/t1.jpg', 20
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/t1.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Oceanfront Room', 'Oceanfront room', 'Rooms', 'assets/images/r1.jpg', 30
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/r1.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Bedroom Interior', 'Bedroom interior', 'Rooms', 'assets/images/r2.jpg', 40
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/r2.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Grilled Fish', 'Grilled fish dish', 'Dining', 'assets/images/f6.jpg', 50
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/f6.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Gourmet Burrata', 'Gourmet burrata dish', 'Dining', 'assets/images/f5.jpg', 60
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/f5.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Oceanview Gym', 'Gym with ocean view', 'Wellness', 'assets/images/g1.jpg', 70
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/g1.jpg');
INSERT INTO `gallery_media` (`title`, `alt_text`, `category`, `image_path`, `sort_order`)
SELECT 'Oceanview Dining', 'Oceanview dining table', 'Dining', 'assets/images/d1.jpg', 80
WHERE NOT EXISTS (SELECT 1 FROM `gallery_media` WHERE `image_path` = 'assets/images/d1.jpg');
