USE `trogons_perch_db`;

ALTER TABLE `reservations`
  ADD COLUMN `actual_check_out` DATE NULL AFTER `check_out_time`,
  ADD COLUMN `actual_check_out_time` TIME NULL AFTER `actual_check_out`,
  ADD CONSTRAINT `chk_reservations_actual_checkout` CHECK (
    (`actual_check_out` IS NULL AND `actual_check_out_time` IS NULL) OR
    (`actual_check_out` IS NOT NULL AND `actual_check_out` > `check_in`
      AND `actual_check_out` < `check_out` AND `actual_check_out_time` IS NOT NULL)
  );
