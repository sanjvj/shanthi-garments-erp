UPDATE columns c
SET sort_order = 22
FROM module_tables mt, modules m
WHERE c.table_id = mt.id
  AND mt.module_id = m.id
  AND m.slug = 'pf'
  AND c.key = 'total_amount';