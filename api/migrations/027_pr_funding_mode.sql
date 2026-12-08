ALTER TABLE purchase_requests ADD COLUMN funding_mode ENUM('advance','reimburse') NULL AFTER status_note;
