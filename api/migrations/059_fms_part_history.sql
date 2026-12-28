CREATE TABLE fms_part_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  part_id INT UNSIGNED NOT NULL,
  action ENUM('create','edit','opname','in','out','adjust') NOT NULL,
  qty_before DECIMAL(12,2) NULL,
  qty_after DECIMAL(12,2) NULL,
  note VARCHAR(500) NULL,
  user_id BIGINT UNSIGNED NULL,
  ref_type VARCHAR(20) NULL,
  ref_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_fms_ph_part (part_id, created_at),
  CONSTRAINT fk_fms_ph_part FOREIGN KEY (part_id) REFERENCES fms_parts (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;