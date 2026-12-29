ALTER TABLE menu_orders
  ADD COLUMN payment_provider ENUM('paymongo', 'xendit') NULL
  AFTER payment_method;

UPDATE menu_orders
SET payment_provider = 'paymongo'
WHERE payment_method IN ('gcash', 'card');
