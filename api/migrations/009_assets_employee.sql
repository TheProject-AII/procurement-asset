ALTER TABLE assets
  ADD COLUMN employee_id INT NULL AFTER user_pic,
  ADD KEY idx_assets_employee (employee_id),
  ADD CONSTRAINT fk_assets_employee FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE SET NULL;
