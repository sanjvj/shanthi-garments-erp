
-- New option lists
INSERT INTO public.option_lists (id, name) VALUES
  ('c1111111-0000-4000-8000-000000000001', 'Pakkal Entry Type'),
  ('c1111111-0000-4000-8000-000000000002', 'Pakkal Names')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.option_values (list_id, value, sort_order) VALUES
  ('c1111111-0000-4000-8000-000000000001', 'Weaver', 1),
  ('c1111111-0000-4000-8000-000000000001', 'Supplier', 2)
ON CONFLICT DO NOTHING;

-- New Pakkal columns
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id, unit)
VALUES
  ('a3333333-0000-4000-8000-000000000010', 'entry_type',       'Entry Type',       'select', 0,  'c1111111-0000-4000-8000-000000000001', NULL),
  ('a3333333-0000-4000-8000-000000000010', 'delivery_bill_no', 'Delivery Bill No', 'text',   15, NULL, NULL),
  ('a3333333-0000-4000-8000-000000000010', 'pakkal_amount',    'Pakkal Amount',    'number', 16, NULL, '₹')
ON CONFLICT DO NOTHING;

-- Backfill existing Pakkal rows as Weaver entries
UPDATE public.data_rows
SET values = values || '{"entry_type":"Weaver"}'::jsonb
WHERE table_id = 'a3333333-0000-4000-8000-000000000010'
  AND (values->>'entry_type') IS NULL;
