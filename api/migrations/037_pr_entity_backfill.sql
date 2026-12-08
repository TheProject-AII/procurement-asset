UPDATE purchase_requests SET entity_id = (SELECT id FROM entities WHERE code = 'MAK'), code = CONCAT('PR-MAK-', LPAD(id, 5, '0')) WHERE entity_id IS NULL
