
-- Bellu option list
INSERT INTO option_lists (id, name) VALUES ('b2222222-0000-4000-8000-000000000001', 'Bellu Type');
INSERT INTO option_values (list_id, value, sort_order) VALUES
  ('b2222222-0000-4000-8000-000000000001', '3 Bellu', 1),
  ('b2222222-0000-4000-8000-000000000001', '4 Bellu', 2);

-- Module
INSERT INTO modules (id, slug, name, icon, sort_order, hidden)
VALUES ('a3333333-0000-4000-8000-000000000001', 'pakkal', 'Pakkal', '📒', 45, false);

-- Module table
INSERT INTO module_tables (id, module_id, name, sort_order)
VALUES ('a3333333-0000-4000-8000-000000000010', 'a3333333-0000-4000-8000-000000000001', 'Pakkal', 1);

-- Columns
INSERT INTO columns (table_id, key, label, data_type, unit, options_list_id, formula, sort_order) VALUES
  ('a3333333-0000-4000-8000-000000000010', 'sno',          'S.No',                'text',    NULL,  NULL, NULL, 1),
  ('a3333333-0000-4000-8000-000000000010', 'date',         'Date',                'date',    NULL,  NULL, NULL, 2),
  ('a3333333-0000-4000-8000-000000000010', 'bill_no',      'Yellow List (Bill No)','text',   NULL,  NULL, NULL, 3),
  ('a3333333-0000-4000-8000-000000000010', 'weaver',       'Weaver / Supplier',   'select',  NULL,  '11111111-aaaa-4000-8000-000000000003', NULL, 4),
  ('a3333333-0000-4000-8000-000000000010', 'bellu_type',   'Bellu Type',          'select',  NULL,  'b2222222-0000-4000-8000-000000000001', NULL, 5),
  ('a3333333-0000-4000-8000-000000000010', 'pakkal_meter', 'Pakkal Metre',        'number',  'm',   NULL, NULL, 6),
  ('a3333333-0000-4000-8000-000000000010', 'in_qty',       'In',                  'number',  NULL,  NULL, NULL, 7),
  ('a3333333-0000-4000-8000-000000000010', 'out_qty',      'Out',                 'number',  NULL,  NULL, NULL, 8),
  ('a3333333-0000-4000-8000-000000000010', 'stock',        'Stock',               'formula', NULL,  NULL, 'in_qty - out_qty', 9),
  ('a3333333-0000-4000-8000-000000000010', 'remarks',      'Remarks',             'text',    NULL,  NULL, NULL, 10);

-- KPIs
INSERT INTO kpis (module_id, label, formula, unit, color, sort_order) VALUES
  ('a3333333-0000-4000-8000-000000000001', 'Total Entries', 'COUNT()',                   NULL,    '#1e3a5f', 1),
  ('a3333333-0000-4000-8000-000000000001', 'Total In',      'SUM(in_qty)',               'Units', '#0F6E56', 2),
  ('a3333333-0000-4000-8000-000000000001', 'Total Out',     'SUM(out_qty)',              'Units', '#C58A1A', 3),
  ('a3333333-0000-4000-8000-000000000001', 'Current Stock', 'SUM(in_qty) - SUM(out_qty)','Units', '#3b6fa0', 4),
  ('a3333333-0000-4000-8000-000000000001', 'Yellow Lists',  'COUNT_DISTINCT(bill_no)',   NULL,    '#B8860B', 5);
