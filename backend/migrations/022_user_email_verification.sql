USE `trogons_perch_db`;

ALTER TABLE `users`
  ADD COLUMN `email_verified_at` DATETIME NULL DEFAULT NULL AFTER `email`;

UPDATE `users`
SET `email_verified_at` = UTC_TIMESTAMP()
WHERE `email_verified_at` IS NULL;
