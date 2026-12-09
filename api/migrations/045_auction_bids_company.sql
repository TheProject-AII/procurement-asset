ALTER TABLE auction_bids
  ADD COLUMN bidder_type ENUM('personal','company') NOT NULL DEFAULT 'personal' AFTER bidder_name,
  ADD COLUMN company_name VARCHAR(150) NULL AFTER bidder_type,
  ADD COLUMN npwp VARCHAR(25) NULL AFTER company_name,
  ADD COLUMN company_address VARCHAR(255) NULL AFTER npwp,
  ADD COLUMN pic_title VARCHAR(80) NULL AFTER company_address
