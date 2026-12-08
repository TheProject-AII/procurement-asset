CREATE TABLE purchase_request_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  item_name VARCHAR(200) NOT NULL,
  qty DECIMAL(12,2) NOT NULL,
  unit VARCHAR(30) NOT NULL,
  est_price DECIMAL(15,2) NULL,
  note VARCHAR(300) NULL,
  PRIMARY KEY (id),
  KEY idx_pri_request (request_id),
  CONSTRAINT fk_pri_request FOREIGN KEY (request_id) REFERENCES purchase_requests (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
