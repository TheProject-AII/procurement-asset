INSERT IGNORE INTO brands (name) SELECT DISTINCT TRIM(brand) FROM assets WHERE brand IS NOT NULL AND TRIM(brand) <> '';
