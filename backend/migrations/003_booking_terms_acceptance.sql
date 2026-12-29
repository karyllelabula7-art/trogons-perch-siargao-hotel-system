-- Record the user's acceptance of the booking cancellation policy.
-- Run after 002_booking_checkout.sql.

USE `trogons_perch_db`;

ALTER TABLE `reservations`
  ADD COLUMN `terms_accepted_at` DATETIME NULL AFTER `special_requests`;
