INSERT INTO pr_counters (entity_id, last_seq) SELECT entity_id, MAX(id) FROM purchase_requests GROUP BY entity_id
