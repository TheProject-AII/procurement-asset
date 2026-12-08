ALTER TABLE purchase_requests MODIFY status ENUM('submitted','checking','revision','to_finance','awaiting_director','approved','purchased','received','cancelled') NOT NULL DEFAULT 'submitted';
