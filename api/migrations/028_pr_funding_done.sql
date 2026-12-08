ALTER TABLE purchase_requests ADD COLUMN funding_done TINYINT(1) NOT NULL DEFAULT 0 AFTER funding_mode;
