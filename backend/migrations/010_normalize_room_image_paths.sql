USE `trogons_perch_db`;

UPDATE `accommodation_types`
SET `cover_image` = REPLACE(`cover_image`, '../../../assets/images/', 'assets/images/')
WHERE `cover_image` LIKE '../../../assets/images/%';
