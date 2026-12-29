USE `trogons_perch_db`;

SET @display_on_home_exists = (
  SELECT COUNT(*)
  FROM `information_schema`.`COLUMNS`
  WHERE `TABLE_SCHEMA` = DATABASE()
    AND `TABLE_NAME` = 'accommodation_types'
    AND `COLUMN_NAME` = 'display_on_home'
);
SET @display_on_home_sql = IF(
  @display_on_home_exists = 0,
  'ALTER TABLE `accommodation_types` ADD COLUMN `display_on_home` TINYINT(1) NOT NULL DEFAULT 1 AFTER `cover_image`',
  'SET @display_on_home_exists = @display_on_home_exists'
);
PREPARE display_on_home_stmt FROM @display_on_home_sql;
EXECUTE display_on_home_stmt;
DEALLOCATE PREPARE display_on_home_stmt;

INSERT INTO `accommodation_types`
  (`slug`,`name`,`category`,`description`,`max_guests`,`cover_image`,`display_on_home`,`status`)
SELECT seed.`slug`,seed.`name`,seed.`category`,seed.`description`,seed.`max_guests`,
  seed.`cover_image`,0,'published'
FROM (
  SELECT 'palm-breeze-cottage' AS `slug`,'Palm Breeze Cottage' AS `name`,
    'Private Cottage' AS `category`,
    'A secluded cottage with a queen bed, shaded garden deck, and a quiet tropical setting.' AS `description`,
    2 AS `max_guests`,'assets/images/t6.jpg' AS `cover_image`
  UNION ALL
  SELECT 'overlook-glamping-dome','Overlook Glamping Dome','Glamping Dome',
    'A private glamping dome with a king bed and an open view over the island canopy.',
    2,'assets/images/t4.jpg'
  UNION ALL
  SELECT 'forest-family-cabin','Forest Family Cabin','Family Cabin',
    'A spacious forest cabin with two queen beds and room for a relaxed family stay.',
    4,'assets/images/t8.jpg'
) AS seed
WHERE NOT EXISTS (
  SELECT 1
  FROM `accommodation_types` AS existing
  WHERE existing.`slug` = seed.`slug`
);

UPDATE `accommodation_types`
SET `display_on_home` = 0
WHERE `slug` IN (
  'palm-breeze-cottage',
  'overlook-glamping-dome',
  'forest-family-cabin'
);

INSERT IGNORE INTO `accommodation_units` (`accommodation_type_id`,`unit_code`,`status`)
SELECT `id`,'PB-401','active'
FROM `accommodation_types`
WHERE `slug` = 'palm-breeze-cottage';
INSERT IGNORE INTO `accommodation_units` (`accommodation_type_id`,`unit_code`,`status`)
SELECT `id`,'OG-501','active'
FROM `accommodation_types`
WHERE `slug` = 'overlook-glamping-dome';
INSERT IGNORE INTO `accommodation_units` (`accommodation_type_id`,`unit_code`,`status`)
SELECT `id`,'FC-601','active'
FROM `accommodation_types`
WHERE `slug` = 'forest-family-cabin';

INSERT IGNORE INTO `nightly_rates` (`accommodation_type_id`,`stay_date`,`amount_pesos`)
WITH RECURSIVE `dates` (`day`) AS (
  SELECT CURDATE()
  UNION ALL
  SELECT `day` + INTERVAL 1 DAY
  FROM `dates`
  WHERE `day` < CURDATE() + INTERVAL 365 DAY
)
SELECT t.`id`,d.`day`,
  CASE t.`slug`
    WHEN 'palm-breeze-cottage' THEN 3200
    WHEN 'overlook-glamping-dome' THEN 3000
    WHEN 'forest-family-cabin' THEN 4500
  END
FROM `accommodation_types` AS t
CROSS JOIN `dates` AS d
WHERE t.`slug` IN (
  'palm-breeze-cottage',
  'overlook-glamping-dome',
  'forest-family-cabin'
);
