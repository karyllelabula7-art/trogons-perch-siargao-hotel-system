-- Clears room-booking test data while preserving user accounts (including admins),
-- accommodation types, units, nightly rates, menu orders, and manual availability blocks.
-- Back up the database before running. This removes every reservation and its room payments.

USE `trogons_perch_db`;

SELECT
  (SELECT COUNT(*) FROM `users` WHERE `role` = 'admin') AS `admin_accounts_before`,
  (SELECT COUNT(*) FROM `reservations`) AS `reservations_to_delete`,
  (SELECT COUNT(*) FROM `payments`) AS `reservation_payments_to_delete`,
  (SELECT COUNT(*) FROM `transaction_messages` WHERE `reservation_id` IS NOT NULL)
    AS `reservation_messages_to_delete`,
  (SELECT COUNT(*) FROM `availability_blocks`) AS `manual_room_blocks_preserved`;

START TRANSACTION;

DELETE FROM `transaction_messages`
WHERE `reservation_id` IS NOT NULL;

DELETE FROM `reservation_nights`;
DELETE FROM `reservation_status_history`;
DELETE FROM `payments`;
DELETE FROM `audit_log`
WHERE `entity_type` = 'reservation';
DELETE FROM `reservations`;

COMMIT;

SELECT
  (SELECT COUNT(*) FROM `users` WHERE `role` = 'admin') AS `admin_accounts_remaining`,
  (SELECT COUNT(*) FROM `reservations`) AS `reservations_remaining`,
  (SELECT COUNT(*) FROM `payments`) AS `reservation_payments_remaining`,
  (SELECT COUNT(*) FROM `transaction_messages` WHERE `reservation_id` IS NOT NULL)
    AS `reservation_messages_remaining`,
  (SELECT COUNT(*) FROM `accommodation_units` WHERE `status` = 'active')
    AS `active_room_units_preserved`,
  (SELECT COUNT(*) FROM `nightly_rates` WHERE `stay_date` >= CURDATE())
    AS `future_nightly_rates_preserved`,
  (SELECT COUNT(*) FROM `availability_blocks`) AS `manual_room_blocks_preserved`;

SELECT
  b.`id`,
  t.`name` AS `room_type`,
  u.`unit_code`,
  b.`starts_on`,
  b.`ends_on`,
  b.`block_type`,
  b.`reason`
FROM `availability_blocks` AS b
JOIN `accommodation_units` AS u ON u.`id` = b.`unit_id`
JOIN `accommodation_types` AS t ON t.`id` = u.`accommodation_type_id`
ORDER BY b.`starts_on`, u.`unit_code`;
