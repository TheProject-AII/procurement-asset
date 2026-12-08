ALTER TABLE users MODIFY role ENUM('admin','staff','so','peminta','procurement') NOT NULL DEFAULT 'staff';
