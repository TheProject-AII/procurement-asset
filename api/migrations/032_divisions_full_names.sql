UPDATE divisions SET name = CASE code
  WHEN 'HR' THEN 'Human Resources'
  WHEN 'ACC' THEN 'Accounting'
  WHEN 'OPS' THEN 'Operations'
  WHEN 'CEO' THEN 'Chief Executive Officer'
  WHEN 'BD' THEN 'Business Development'
  WHEN 'ADM' THEN 'Administration'
  WHEN 'IT' THEN 'Information Technology'
  WHEN 'LEG' THEN 'Legal'
  ELSE name END
