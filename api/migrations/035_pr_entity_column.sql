ALTER TABLE purchase_requests ADD COLUMN entity_id SMALLINT UNSIGNED NULL AFTER code, ADD CONSTRAINT fk_pr_entity FOREIGN KEY (entity_id) REFERENCES entities (id)
