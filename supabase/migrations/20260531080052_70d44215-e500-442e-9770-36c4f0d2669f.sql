-- 1. Create new option list for Pakkal Yarn Types
INSERT INTO public.option_lists (id, name)
VALUES ('c1111111-0000-4000-8000-000000000003', 'Pakkal Yarn Types')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.option_values (list_id, value, sort_order, is_active)
VALUES ('c1111111-0000-4000-8000-000000000003', '240 JARI', 0, true)
ON CONFLICT DO NOTHING;

-- 2. Add new pakkal_details column on Production Flow table, positioned where pakkal_yarns sits.
WITH pf AS (
  SELECT mt.id AS table_id
  FROM public.module_tables mt
  JOIN public.modules m ON m.id = mt.module_id
  WHERE m.slug = 'pf'
  LIMIT 1
),
old_col AS (
  SELECT c.sort_order FROM public.columns c, pf
  WHERE c.table_id = pf.table_id AND c.key = 'pakkal_yarns'
  LIMIT 1
)
INSERT INTO public.columns (table_id, key, label, data_type, options_list_id, sort_order, hidden)
SELECT pf.table_id, 'pakkal_details', 'Pakkal Details', 'pakkal_details',
       'c1111111-0000-4000-8000-000000000003',
       COALESCE((SELECT sort_order FROM old_col), 100),
       false
FROM pf
ON CONFLICT DO NOTHING;

-- 3. Hide the legacy single-value pakkal_yarns and pakkal_meter columns on Production Flow
UPDATE public.columns c
SET hidden = true
FROM public.module_tables mt, public.modules m
WHERE c.table_id = mt.id AND mt.module_id = m.id AND m.slug = 'pf'
  AND c.key IN ('pakkal_yarns', 'pakkal_meter');

-- 4. Backfill data_rows.values: seed pakkal_details from legacy pakkal_meter where missing
UPDATE public.data_rows dr
SET values = dr.values || jsonb_build_object(
  'pakkal_details',
  jsonb_build_array(jsonb_build_object('yarn', '', 'meter', (dr.values->>'pakkal_meter')::numeric))
)
FROM public.module_tables mt, public.modules m
WHERE dr.table_id = mt.id AND mt.module_id = m.id AND m.slug = 'pf'
  AND (dr.values ? 'pakkal_meter')
  AND NOT (dr.values ? 'pakkal_details')
  AND dr.values->>'pakkal_meter' ~ '^-?[0-9]+(\.[0-9]+)?$';