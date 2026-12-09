CREATE TABLE auction_bids (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  auction_id BIGINT UNSIGNED NOT NULL,
  bidder_name VARCHAR(100) NOT NULL,
  bidder_phone VARCHAR(30) NOT NULL,
  bidder_email VARCHAR(150) NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  ip VARCHAR(45) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bids_auction_amount (auction_id, amount),
  CONSTRAINT fk_bids_auction FOREIGN KEY (auction_id) REFERENCES auctions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
