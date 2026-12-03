ALTER TABLE assets ADD COLUMN code_provisional TINYINT(1) NOT NULL DEFAULT 0 AFTER asset_code;
