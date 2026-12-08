UPDATE entities SET name = CASE code
  WHEN 'MUI' THEN 'PT. Mitra Untuk Indonesia'
  WHEN 'MAK' THEN 'PT. Meraki Asa Khatulistiwa'
  WHEN 'GTP' THEN 'PT. Meraki Asa Khatulistiwa GANBARU'
  WHEN 'AII' THEN 'PT. Asia Investment Indonesia'
  ELSE name END
