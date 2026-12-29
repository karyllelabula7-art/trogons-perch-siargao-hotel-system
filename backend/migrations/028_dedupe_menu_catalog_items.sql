USE `trogons_perch_db`;

CREATE TABLE IF NOT EXISTS `menu_catalog_items_duplicate_backup`
LIKE `menu_catalog_items`;

START TRANSACTION;

INSERT IGNORE INTO `menu_catalog_items_duplicate_backup`
SELECT duplicate.*
FROM `menu_catalog_items` AS duplicate
WHERE EXISTS (
  SELECT 1
  FROM `menu_catalog_items` AS retained
  WHERE retained.`id` < duplicate.`id`
    AND retained.`category` = duplicate.`category`
    AND LOWER(REGEXP_REPLACE(retained.`name`, '[^[:alnum:]]+', '')) =
        LOWER(REGEXP_REPLACE(duplicate.`name`, '[^[:alnum:]]+', ''))
    AND LOWER(REGEXP_REPLACE(retained.`order_option`, '[^[:alnum:]]+', '')) =
        LOWER(REGEXP_REPLACE(duplicate.`order_option`, '[^[:alnum:]]+', ''))
    AND CAST(REGEXP_REPLACE(retained.`display_price`, '[^0-9]', '') AS UNSIGNED) =
        CAST(REGEXP_REPLACE(duplicate.`display_price`, '[^0-9]', '') AS UNSIGNED)
);

DELETE duplicate
FROM `menu_catalog_items` AS duplicate
JOIN `menu_catalog_items` AS retained
  ON retained.`id` < duplicate.`id`
  AND retained.`category` = duplicate.`category`
  AND LOWER(REGEXP_REPLACE(retained.`name`, '[^[:alnum:]]+', '')) =
      LOWER(REGEXP_REPLACE(duplicate.`name`, '[^[:alnum:]]+', ''))
  AND LOWER(REGEXP_REPLACE(retained.`order_option`, '[^[:alnum:]]+', '')) =
      LOWER(REGEXP_REPLACE(duplicate.`order_option`, '[^[:alnum:]]+', ''))
  AND CAST(REGEXP_REPLACE(retained.`display_price`, '[^0-9]', '') AS UNSIGNED) =
      CAST(REGEXP_REPLACE(duplicate.`display_price`, '[^0-9]', '') AS UNSIGNED);

COMMIT;

SET @menu_catalog_identity_index_exists = (
  SELECT COUNT(*)
  FROM `information_schema`.`statistics`
  WHERE `table_schema` = DATABASE()
    AND `table_name` = 'menu_catalog_items'
    AND `index_name` = 'uq_menu_catalog_item_identity'
);

SET @menu_catalog_identity_index_sql = IF(
  @menu_catalog_identity_index_exists > 0,
  'SET @menu_catalog_identity_index_exists = @menu_catalog_identity_index_exists',
  'ALTER TABLE `menu_catalog_items` ADD UNIQUE KEY `uq_menu_catalog_item_identity` (`category`, `name`, `display_price`, `order_option`)'
);

PREPARE menu_catalog_identity_index_stmt FROM @menu_catalog_identity_index_sql;
EXECUTE menu_catalog_identity_index_stmt;
DEALLOCATE PREPARE menu_catalog_identity_index_stmt;
