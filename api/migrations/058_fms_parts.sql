CREATE TABLE fms_parts (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  part_no VARCHAR(60) NULL,
  name VARCHAR(160) NOT NULL,
  kind ENUM('sparepart','material') NOT NULL DEFAULT 'sparepart',
  kondisi ENUM('baru','bekas') NOT NULL DEFAULT 'baru',
  unit VARCHAR(20) NOT NULL DEFAULT 'pcs',
  qty DECIMAL(12,2) NOT NULL DEFAULT 0,
  min_stock DECIMAL(12,2) NOT NULL DEFAULT 0,
  unit_price DECIMAL(15,2) NULL,
  note VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fms_part_no_kondisi (part_no, kondisi),
  KEY idx_fms_parts_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;