CREATE TABLE divisions (
  id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(10) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE locations (
  id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE asset_counters (
  entity_id SMALLINT UNSIGNED NOT NULL,
  category_id SMALLINT UNSIGNED NOT NULL,
  period CHAR(4) NOT NULL,
  last_seq INT UNSIGNED NOT NULL,
  PRIMARY KEY (entity_id, category_id, period),
  FOREIGN KEY (entity_id) REFERENCES entities (id),
  FOREIGN KEY (category_id) REFERENCES categories (id)
);

INSERT INTO divisions (code, name) VALUES
  ('HR', 'HR'),
  ('ACC', 'ACC'),
  ('OPS', 'OPS');

INSERT INTO locations (name) VALUES
  ('Plaza Asia'),
  ('Summitmas'),
  ('Sumedang'),
  ('Bandung');