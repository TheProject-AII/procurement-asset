UPDATE fms_parts SET kondisi = CASE kondisi WHEN 'baru' THEN 'new' WHEN 'bekas' THEN 'refurbished' ELSE kondisi END;
