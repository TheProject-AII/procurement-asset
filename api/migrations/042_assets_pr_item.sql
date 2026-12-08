ALTER TABLE assets ADD COLUMN pr_item_id BIGINT UNSIGNED NULL, ADD KEY idx_assets_pr_item (pr_item_id)
