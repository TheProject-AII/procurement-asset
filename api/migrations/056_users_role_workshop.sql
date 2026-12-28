ALTER TABLE users MODIFY role ENUM('admin','staff','so','peminta','procurement','mekanik','manager') NOT NULL DEFAULT 'staff';
