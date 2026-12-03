CREATE TABLE asset_photos (
  asset_id BIGINT UNSIGNED NOT NULL,
  slot ENUM('depan','atas','bawah','samping') NOT NULL,
  object_key VARCHAR(255) NOT NULL,
  content_type VARCHAR(50) NOT NULL DEFAULT 'image/jpeg',
  size_bytes INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (asset_id, slot),
  CONSTRAINT fk_asset_photos_asset FOREIGN KEY (asset_id) REFERENCES assets (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;