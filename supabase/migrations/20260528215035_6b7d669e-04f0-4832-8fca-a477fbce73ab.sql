
-- Reorder existing Pakkal columns to make room for new ones
UPDATE public.columns SET sort_order = 5 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'weaver';
UPDATE public.columns SET sort_order = 8 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'bellu_type';
UPDATE public.columns SET sort_order = 10 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'pakkal_meter';
UPDATE public.columns SET sort_order = 11 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'in_qty';
UPDATE public.columns SET sort_order = 12 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'out_qty';
UPDATE public.columns SET sort_order = 13 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'stock';
UPDATE public.columns SET sort_order = 14 WHERE table_id = 'a3333333-0000-4000-8000-000000000010' AND key = 'remarks';

-- New columns on Pakkal
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id)
VALUES
  ('a3333333-0000-4000-8000-000000000010', 'design',     'Design',      'select', 4, '11111111-aaaa-4000-8000-000000000001'),
  ('a3333333-0000-4000-8000-000000000010', 'pt_no',      'PT (Page No)','text',   6, NULL),
  ('a3333333-0000-4000-8000-000000000010', 'color',      'Color',       'text',   7, NULL),
  ('a3333333-0000-4000-8000-000000000010', 'ends_count', 'No. of Ends', 'number', 9, NULL)
ON CONFLICT DO NOTHING;

-- Extend Bellu Type options to cover PF numeric values
INSERT INTO public.option_values (list_id, value, sort_order)
SELECT 'b2222222-0000-4000-8000-000000000001', v, s FROM (VALUES ('5 Bellu', 3), ('6 Bellu', 4)) AS t(v, s)
WHERE NOT EXISTS (
  SELECT 1 FROM public.option_values
  WHERE list_id = 'b2222222-0000-4000-8000-000000000001' AND value = t.v
);
