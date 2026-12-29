USE `trogons_perch_db`;

ALTER TABLE `users`
  ADD COLUMN `profile_cover_image_url` VARCHAR(2048) NULL DEFAULT NULL
  AFTER `profile_image_url`;
