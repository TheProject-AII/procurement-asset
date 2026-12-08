DELETE FROM divisions
 WHERE code = 'SCH'
   AND NOT EXISTS (SELECT 1 FROM assets WHERE assets.division_id = divisions.id)
   AND NOT EXISTS (SELECT 1 FROM purchase_requests WHERE purchase_requests.division_id = divisions.id)
