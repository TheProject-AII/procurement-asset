CREATE TABLE employees (
  id INT NOT NULL AUTO_INCREMENT,
  hris_user_id INT NOT NULL,
  nik VARCHAR(30) NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NULL,
  department VARCHAR(100) NULL,
  position VARCHAR(100) NULL,
  hris_company_id INT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  synced_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_employees_hris_user (hris_user_id),
  KEY idx_employees_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
