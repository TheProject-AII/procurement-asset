CREATE TABLE auctions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  asset_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NULL,
  start_price DECIMAL(14,2) NOT NULL,
  bid_step DECIMAL(14,2) NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  extend_minutes TINYINT UNSIGNED NOT NULL DEFAULT 5,
  pickup_location VARCHAR(200) NULL,
  status ENUM('draft','active','closed','sold','cancelled') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_auctions_status_ends (status, ends_at),
  KEY idx_auctions_asset (asset_id),
  CONSTRAINT fk_auctions_asset FOREIGN KEY (asset_id) REFERENCES assets (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
