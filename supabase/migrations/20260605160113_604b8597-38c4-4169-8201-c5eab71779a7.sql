
-- Product Category option list
INSERT INTO public.option_lists (id, name)
VALUES ('a1b2c3d4-0020-4000-8000-000000000020', 'Product Category')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.option_values (list_id, value, sort_order, is_active) VALUES
  ('a1b2c3d4-0020-4000-8000-000000000020', 'Saree', 1, true),
  ('a1b2c3d4-0020-4000-8000-000000000020', 'Dhoti', 2, true),
  ('a1b2c3d4-0020-4000-8000-000000000020', 'Shirting', 3, true),
  ('a1b2c3d4-0020-4000-8000-000000000020', 'Suiting', 4, true)
ON CONFLICT DO NOTHING;

WITH t AS (
  SELECT mt.id FROM public.module_tables mt
  JOIN public.modules m ON m.id = mt.module_id
  WHERE m.slug = 'ord' LIMIT 1
)
-- Shift items, total, status, remarks, gst_amount, net_value down
UPDATE public.columns SET sort_order = sort_order + 2
WHERE table_id = (SELECT id FROM t)
  AND key IN ('items','amount','status','remarks','gst_amount','net_value');

-- Insert product_category at sort 12 (before items which becomes 14)
WITH t AS (
  SELECT mt.id FROM public.module_tables mt
  JOIN public.modules m ON m.id = mt.module_id
  WHERE m.slug = 'ord' LIMIT 1
)
INSERT INTO public.columns (table_id, key, label, data_type, options_list_id, sort_order, form_col_span)
SELECT id, 'product_category', 'Product Category', 'select',
       'a1b2c3d4-0020-4000-8000-000000000020', 12, 1 FROM t
ON CONFLICT DO NOTHING;

-- Insert gst_percent at sort 13 (between product_category and items)
WITH t AS (
  SELECT mt.id FROM public.module_tables mt
  JOIN public.modules m ON m.id = mt.module_id
  WHERE m.slug = 'ord' LIMIT 1
)
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, form_col_span, unit)
SELECT id, 'gst_percent', 'GST %', 'number', 13, 1, '%' FROM t
ON CONFLICT DO NOTHING;

-- Update GST and Net Value formulas to use gst_percent
WITH t AS (
  SELECT mt.id FROM public.module_tables mt
  JOIN public.modules m ON m.id = mt.module_id
  WHERE m.slug = 'ord' LIMIT 1
)
UPDATE public.columns
SET formula = 'amount * gst_percent / 100', label = 'GST Amount'
WHERE table_id = (SELECT id FROM t) AND key = 'gst_amount';

WITH t AS (
  SELECT mt.id FROM public.module_tables mt
  JOIN public.modules m ON m.id = mt.module_id
  WHERE m.slug = 'ord' LIMIT 1
)
UPDATE public.columns
SET formula = 'amount + amount * gst_percent / 100'
WHERE table_id = (SELECT id FROM t) AND key = 'net_value';
