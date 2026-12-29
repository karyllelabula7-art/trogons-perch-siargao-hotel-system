ALTER TABLE `reservations`
  MODIFY COLUMN `status` ENUM(
    'pending_payment','pending_confirmation','confirmed','checked_in','completed','cancelled','expired'
  ) NOT NULL DEFAULT 'pending_payment';
