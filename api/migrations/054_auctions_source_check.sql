ALTER TABLE auctions ADD CONSTRAINT chk_auctions_source CHECK ((asset_id IS NOT NULL AND vehicle_id IS NULL) OR (asset_id IS NULL AND vehicle_id IS NOT NULL))
