ALTER TABLE menu_orders
  MODIFY COLUMN payment_provider ENUM('paymongo', 'xendit', 'demo') NULL;
