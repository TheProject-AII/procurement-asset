ALTER TABLE auctions ADD KEY idx_auctions_vehicle (vehicle_id), ADD CONSTRAINT fk_auctions_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE RESTRICT
