CREATE TABLE stock_movements (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  stock_item_id INT UNSIGNED NOT NULL,
  move_type ENUM('in','out','adjust') NOT NULL,
  change_qty DECIMAL(12,2) NOT NULL,
  ref_type VARCHAR(20) NULL,
  ref_id INT UNSIGNED NULL,
  note VARCHAR(300) NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_move_item (stock_item_id),
  KEY idx_move_ref (ref_type, ref_id),
  CONSTRAINT fk_move_item FOREIGN KEY (stock_item_id) REFERENCES stock_items (id) ON DELETE CASCADE
) ENGINE=InnoDB
