
-- Sizing Log column changes
DELETE FROM public.columns
WHERE table_id = '4d720b99-c38d-4d65-89d3-321d85627274'
  AND key IN ('size', 'description');

-- Convert yellow_list to text & move after date (sort_order 3)
UPDATE public.columns
SET data_type = 'text', options_list_id = NULL, sort_order = 3
WHERE table_id = '4d720b99-c38d-4d65-89d3-321d85627274'
  AND key = 'yellow_list';

UPDATE public.columns
SET data_type = 'text', options_list_id = NULL, sort_order = 3
WHERE table_id = '73b04753-5f7b-4df1-be0b-5d6989734f4e'
  AND key = 'yellow_list';

-- Clean any pre-existing boolean yellow_list values in stored rows (sizing + dye)
UPDATE public.data_rows
SET values = values - 'yellow_list'
WHERE table_id IN ('4d720b99-c38d-4d65-89d3-321d85627274','73b04753-5f7b-4df1-be0b-5d6989734f4e')
  AND (values->'yellow_list' = 'true'::jsonb OR values->'yellow_list' = 'false'::jsonb);

-- Strip size/description values from sizing rows
UPDATE public.data_rows
SET values = values - 'size' - 'description'
WHERE table_id = '4d720b99-c38d-4d65-89d3-321d85627274';

-- Add 3rd sizing + total amount formula
INSERT INTO public.columns (table_id, key, label, data_type, unit, sort_order, hidden) VALUES
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'sizing3', '3rd Sizing Amount', 'number', '₹', 12, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'sizing3_at', '3rd Sizing At', 'text', NULL, 13, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'total_amount', 'Total Amount', 'formula', '₹', 14, false)
ON CONFLICT DO NOTHING;

UPDATE public.columns
SET formula = 'sizing1 + sizing2 + sizing3 + outsource_amount'
WHERE table_id = '4d720b99-c38d-4d65-89d3-321d85627274' AND key = 'total_amount';

-- Sizing KPIs: in-house vs outsource amounts (like dying)
DELETE FROM public.kpis
WHERE module_id = (SELECT id FROM public.modules WHERE slug = 'size')
  AND label IN ('In-House Amount','Out-Source Amount');

INSERT INTO public.kpis (module_id, label, formula, unit, color, sort_order)
SELECT id, 'In-House Amount', 'SUM(sizing1) + SUM(sizing2) + SUM(sizing3)', '₹', '#0d7a5f', 10
FROM public.modules WHERE slug = 'size';

INSERT INTO public.kpis (module_id, label, formula, unit, color, sort_order)
SELECT id, 'Out-Source Amount', 'SUM(outsource_amount)', '₹', '#c44569', 11
FROM public.modules WHERE slug = 'size';
