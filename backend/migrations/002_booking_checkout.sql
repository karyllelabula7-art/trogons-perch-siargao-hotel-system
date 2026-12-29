-- Booking guest details and hosted-checkout persistence.
-- Run after 001_booking_core.sql.

USE `trogons_perch_db`;

ALTER TABLE `reservations`
  ADD COLUMN `guest_country` VARCHAR(80) NULL AFTER `guest_phone`,
  ADD COLUMN `guest_date_of_birth` DATE NULL AFTER `guest_country`,
  ADD COLUMN `check_in_time` TIME NOT NULL DEFAULT '14:00:00' AFTER `check_out`,
  ADD COLUMN `check_out_time` TIME NOT NULL DEFAULT '11:00:00' AFTER `check_in_time`,
  ADD COLUMN `airport_transfer` TINYINT(1) NOT NULL DEFAULT 0 AFTER `additional_charges_pesos`,
  ADD COLUMN `airport_transfer_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER `airport_transfer`,
  ADD COLUMN `eco_levy_pesos` BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER `airport_transfer_pesos`;

ALTER TABLE `payments`
  ADD COLUMN `checkout_url` VARCHAR(2048) NULL AFTER `external_reference`;
