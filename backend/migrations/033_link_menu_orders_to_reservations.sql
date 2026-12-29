USE `trogons_perch_db`;

ALTER TABLE `menu_orders`
  ADD COLUMN `reservation_id` BIGINT UNSIGNED NULL AFTER `user_id`,
  ADD KEY `idx_menu_orders_reservation` (`reservation_id`),
  ADD CONSTRAINT `fk_menu_orders_reservation`
    FOREIGN KEY (`reservation_id`) REFERENCES `reservations` (`id`)
    ON UPDATE CASCADE ON DELETE SET NULL;
