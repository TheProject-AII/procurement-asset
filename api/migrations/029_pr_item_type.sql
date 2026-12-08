ALTER TABLE purchase_request_items ADD COLUMN item_type ENUM('asset','consumable') NOT NULL DEFAULT 'consumable' AFTER item_name;
