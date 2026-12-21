CREATE TABLE vehicle_opname (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  vehicle_id INT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  checked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_fields VARCHAR(500) NULL,
  note VARCHAR(500) NULL,
  PRIMARY KEY (id),
  KEY idx_vopname_vehicle (vehicle_id, checked_at),
  KEY idx_vopname_user (user_id, checked_at),
  CONSTRAINT fk_vopname_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
