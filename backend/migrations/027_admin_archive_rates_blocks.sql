USE `trogons_perch_db`;

ALTER TABLE `nightly_rates`
  ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1 AFTER `amount_pesos`,
  ADD KEY `idx_nightly_rates_type_active_date` (`accommodation_type_id`, `is_active`, `stay_date`);

ALTER TABLE `availability_blocks`
  ADD COLUMN `is_active` TINYINT(1) NOT NULL DEFAULT 1 AFTER `reason`,
  ADD KEY `idx_availability_blocks_unit_active_dates` (`unit_id`, `is_active`, `starts_on`, `ends_on`);
