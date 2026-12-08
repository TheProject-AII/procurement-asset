CREATE TABLE purchase_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  code VARCHAR(30) NULL,
  requester_id BIGINT UNSIGNED NOT NULL,
  site VARCHAR(30) NOT NULL,
  division_id BIGINT UNSIGNED NULL,
  superior_name VARCHAR(150) NOT NULL,
  needed_date DATE NULL,
  reason VARCHAR(500) NULL,
  status ENUM('submitted','checking','approved','revision','finance_memo','paid','received','cancelled') NOT NULL DEFAULT 'submitted',
  status_note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pr_code (code),
  KEY idx_pr_requester (requester_id),
  KEY idx_pr_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
