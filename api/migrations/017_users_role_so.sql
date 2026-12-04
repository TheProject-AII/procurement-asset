ALTER TABLE users MODIFY role ENUM('admin','staff','so') NOT NULL DEFAULT 'staff';
