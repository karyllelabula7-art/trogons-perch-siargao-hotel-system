USE `trogons_perch_db`;

ALTER TABLE `menu_orders`
  MODIFY `status` ENUM(
    'pending_payment','paid','pending_confirmation','confirmed','preparing','ready','completed','cancelled'
  ) NOT NULL DEFAULT 'pending_payment',
  ADD COLUMN `subtotal_pesos` BIGINT UNSIGNED NULL AFTER `customer_note`,
  ADD COLUMN `vat_pesos` BIGINT UNSIGNED NULL AFTER `subtotal_pesos`,
  ADD COLUMN `service_charge_pesos` BIGINT UNSIGNED NULL AFTER `vat_pesos`,
  ADD COLUMN `total_pesos` BIGINT UNSIGNED NULL AFTER `service_charge_pesos`,
  ADD COLUMN `payment_status` ENUM('pending','verified','failed') NULL AFTER `status`,
  ADD COLUMN `payment_note` VARCHAR(500) NULL AFTER `payment_status`,
  ADD COLUMN `payment_reference` VARCHAR(160) NULL AFTER `payment_status`,
  ADD COLUMN `checkout_url` VARCHAR(500) NULL AFTER `payment_reference`,
  ADD COLUMN `paid_at` DATETIME NULL AFTER `checkout_url`,
  ADD UNIQUE KEY `uq_menu_orders_payment_reference` (`payment_reference`);

INSERT IGNORE INTO `menu_catalog_items` (`category`, `name`, `display_price`, `is_active`) VALUES
  ('breakfast','Bacon Benedict Eggs','₱390',1),
  ('breakfast','Salmon Benedict Eggs','₱590',1),
  ('breakfast','Spinach Benedict Eggs','₱360',1),
  ('breakfast','Fish Rice Bowl','₱350',1),
  ('breakfast','Chorizo Rice Bowl','₱360',1),
  ('breakfast','Trogon''s Tapsilog','₱330',1),
  ('breakfast','Bacon Omelette','₱420',1),
  ('breakfast','Salmon Omelette','₱600',1),
  ('breakfast','Veggie Omelette','₱340',1),
  ('breakfast','English Breakfast','₱520',1),
  ('breakfast','Pancakes with Fruits','₱300',1),
  ('breakfast','Ham & Cheese Pancakes','₱330',1),
  ('breakfast','Yogurt & Tropical Fruits with Granola','₱360',1),
  ('breakfast','Ham & Cheese Truffle','₱510',1),
  ('breakfast','Tropical Fruit Platter','₱320',1),
  ('pizza','The Veggie One','₱530',1),
  ('pizza','From Asturias','₱560',1),
  ('pizza','Hawaiian','₱570',1),
  ('pizza','Four Cheese','₱600',1),
  ('pizza','Horizon','₱580',1),
  ('pizza','Margherita','₱440',1),
  ('pizza','Tartufata','₱610',1),
  ('pizza','Strati','₱730',1),
  ('specials','Seafood Platter','₱2,900',1),
  ('specials','Glazed Pork Ribs','₱790',1),
  ('specials','Prawn Cocktail Salad','₱640',1),
  ('specials','Octopus Carpaccio','₱550',1),
  ('specials','Fish Tacos','₱530',1),
  ('crudos','Tuna Carpaccio','₱520',1),
  ('crudos','Ceviche “Kinilaw”','₱395',1),
  ('crudos','Beef Carpaccio','₱790',1),
  ('crudos','Salmon Tartare','₱660',1),
  ('crudos','Tuna Kimchi Toast','₱520',1),
  ('crudos','Steak Tartare · 160 g','₱1,050',1),
  ('salads','Organic Arugula Salad','₱440',1),
  ('salads','Burrata Salad','₱820',1),
  ('salads','Pineapple Chicken Salad','₱550',1),
  ('salads','“Horiatiki” Greek Salad','₱430',1),
  ('salads','Smoked Salmon Salad','₱580',1),
  ('mains','Beef Noodle Soup','₱560',1),
  ('mains','Cauliflower Curry','₱540',1),
  ('mains','Grilled Squid','₱510',1),
  ('mains','Trogon''s Fritter Platter','₱1,030',1),
  ('mains','Salmon Fillet','₱960',1),
  ('mains','Catch of the Day','₱530',1),
  ('mains','Pacifico Tuna','₱550',1),
  ('mains','Garlic Lobster · 350 g','₱990',1),
  ('mains','Slow-Cooked Pork Belly','₱540',1),
  ('mains','Roasted Chicken','₱530',1),
  ('pasta','Carbonara Pasta','₱660',1),
  ('pasta','Seafood Pasta','₱640',1),
  ('desserts','Chocolate Cake','₱330',1),
  ('desserts','Crema Catalana','₱290',1),
  ('desserts','Mango Float','₱290',1),
  ('desserts','Trogon''s Cheesecake','₱330',1);

UPDATE `menu_catalog_items`
SET `display_price` = CONCAT('PHP ', SUBSTRING(`display_price`, 4))
WHERE HEX(`display_price`) REGEXP '^C394C3A9E29692';

UPDATE `menu_catalog_items`
SET `name` = CONCAT('Ceviche ', CONVERT(0xE2809C USING utf8mb4), 'Kinilaw', CONVERT(0xE2809D USING utf8mb4))
WHERE `category` = 'crudos' AND `name` LIKE 'Ceviche %';

UPDATE `menu_catalog_items`
SET `name` = CONCAT('Steak Tartare ', CONVERT(0xC2B7 USING utf8mb4), ' 160 g')
WHERE `category` = 'crudos' AND `name` LIKE 'Steak Tartare %';

UPDATE `menu_catalog_items`
SET `name` = CONCAT(CONVERT(0xE2809C USING utf8mb4), 'Horiatiki', CONVERT(0xE2809D USING utf8mb4), ' Greek Salad')
WHERE `category` = 'salads' AND `name` LIKE '%Horiatiki%';

UPDATE `menu_catalog_items`
SET `name` = CONCAT('Garlic Lobster ', CONVERT(0xC2B7 USING utf8mb4), ' 350 g')
WHERE `category` = 'mains' AND `name` LIKE 'Garlic Lobster %';
