-- Kategori: ITE -> IT, kolom diperlebar jadi VARCHAR(3) supaya muat kode 2 huruf
ALTER TABLE categories MODIFY code VARCHAR(3) NOT NULL;

UPDATE categories SET code = 'IT', name = 'IT Equipment' WHERE code = 'ITE';
UPDATE categories SET name = 'Electronics' WHERE code = 'ELC';
UPDATE categories SET name = 'Office Furniture' WHERE code = 'FUR';

INSERT IGNORE INTO categories (code, name, default_useful_life_years) VALUES
  ('OFF', 'Office Equipment', 4),
  ('VEH', 'Vehicle', 8),
  ('BLD', 'Building Facilities', 10);

-- Entity
INSERT IGNORE INTO entities (code, name) VALUES ('AII', 'AII');

-- Divisi (HR, ACC, OPS sudah ada)
INSERT IGNORE INTO divisions (code, name) VALUES
  ('CEO', 'CEO'),
  ('BD',  'BD'),
  ('SCH', 'SCH'),
  ('ADM', 'ADM'),
  ('IT',  'IT'),
  ('LEG', 'LEG');

-- Lokasi (Plaza Asia, Summitmas, Sumedang, Bandung sudah ada)
INSERT IGNORE INTO locations (name) VALUES
  ('Harapan Indah'),
  ('Cikarang'),
  ('Malang'),
  ('Kranggan');