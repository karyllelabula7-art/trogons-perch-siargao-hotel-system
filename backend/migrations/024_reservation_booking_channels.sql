-- Distinguish website reservations from reservations entered by resort staff.
-- Existing reservations remain classified as online.

USE `trogons_perch_db`;

ALTER TABLE `reservations`
  ADD COLUMN `booking_channel` ENUM('online','front_desk') NOT NULL DEFAULT 'online' AFTER `user_id`,
  ADD KEY `idx_reservations_booking_channel` (`booking_channel`);
