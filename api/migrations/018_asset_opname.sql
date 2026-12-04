CREATE TABLE asset_opname (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  checked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  changed_fields VARCHAR(500) NULL,
  note VARCHAR(500) NULL,
  PRIMARY KEY (id),
  KEY idx_opname_asset (asset_id, checked_at),
  KEY idx_opname_user (user_id, checked_at),
  CONSTRAINT fk_opname_asset FOREIGN KEY (asset_id) REFERENCES assets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;