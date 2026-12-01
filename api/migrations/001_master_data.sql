CREATE TABLE entities (
  id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code CHAR(3) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
  id SMALLINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code CHAR(3) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  default_useful_life_years TINYINT UNSIGNED NOT NULL DEFAULT 4,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO entities (code, name) VALUES
  ('MUI', 'MUI'),
  ('GTP', 'GTP'),
  ('MAK', 'MAK');

INSERT INTO categories (code, name, default_useful_life_years) VALUES
  ('ITE', 'IT Equipment', 4),
  ('ELC', 'Electronics', 4),
  ('FUR', 'Office Furniture', 4);