
-- Option lists
INSERT INTO public.option_lists (id, name) VALUES
  ('d1111111-0000-4000-8000-000000000010', 'Dye Main Category'),
  ('d1111111-0000-4000-8000-000000000011', 'Dye Process')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.option_values (list_id, value, sort_order) VALUES
  ('d1111111-0000-4000-8000-000000000010', 'Boiling', 0),
  ('d1111111-0000-4000-8000-000000000011', '1st', 0),
  ('d1111111-0000-4000-8000-000000000011', '2nd', 1),
  ('d1111111-0000-4000-8000-000000000011', '3rd', 2);

-- New columns on the Dying module table
INSERT INTO public.columns (table_id, key, label, data_type, unit, options_list_id, formula, sort_order, hidden) VALUES
  ('73b04753-5f7b-4df1-be0b-5d6989734f4e', 'main_category', 'Main Category', 'select', NULL, 'd1111111-0000-4000-8000-000000000010', NULL, 15, false),
  ('73b04753-5f7b-4df1-be0b-5d6989734f4e', 'process',       'Process',       'select', NULL, 'd1111111-0000-4000-8000-000000000011', NULL, 35, false),
  ('73b04753-5f7b-4df1-be0b-5d6989734f4e', 'rate',          'Rate / Kattu',  'number', '₹',  NULL, NULL, 55, false),
  ('73b04753-5f7b-4df1-be0b-5d6989734f4e', 'line_total',    'Total',         'formula','₹',  NULL, '(qty || 0) * (rate || 0)', 56, false);
