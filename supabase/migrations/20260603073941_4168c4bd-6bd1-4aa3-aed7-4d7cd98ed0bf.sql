
-- Pakkal table: add new computed/structured columns
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id, hidden) VALUES
  ('a3333333-0000-4000-8000-000000000010', 'pakkal_sets',     'Pakkal Sets',        'pakkal_details', 20, 'c1111111-0000-4000-8000-000000000002', false),
  ('a3333333-0000-4000-8000-000000000010', 'per_page_meter',  'Per Page (m)',       'number',         21, NULL, false),
  ('a3333333-0000-4000-8000-000000000010', 'pakkal_given',    'Pakkal Given (m)',   'number',         22, NULL, false),
  ('a3333333-0000-4000-8000-000000000010', 'pages_full',      'Full Pages',         'number',         23, NULL, false),
  ('a3333333-0000-4000-8000-000000000010', 'last_page_meter', 'Last Page (m)',      'number',         24, NULL, false),
  ('a3333333-0000-4000-8000-000000000010', 'pt_end_page',     'End Page',           'number',         25, NULL, false),
  ('a3333333-0000-4000-8000-000000000010', 'excess_meter',    'Excess / Hold (m)',  'number',         26, NULL, false),
  ('a3333333-0000-4000-8000-000000000010', 'hold_after',      'Hold Balance (m)',   'number',         27, NULL, false);

-- Hide legacy Pakkal columns from new entries (keep historical data intact)
UPDATE public.columns SET hidden = true
WHERE table_id = 'a3333333-0000-4000-8000-000000000010'
  AND key IN ('entry_type','sno','color','bellu_type','ends_count','pakkal_meter','in_qty','out_qty','stock','pakkal_amount');

-- Weaver Pay: add hold_meter + source_pakkal_id for auto hold events
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, hidden) VALUES
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'hold_meter',       'Hold (m)',       'number', 30, false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'source_pakkal_id', 'Source Pakkal',  'text',   31, true);

-- Add "Pakkal Hold" as an allowed Weaver Pay entry type (list c1111111-...0001)
INSERT INTO public.option_values (list_id, value, sort_order, is_active)
SELECT 'c1111111-0000-4000-8000-000000000001', 'Pakkal Hold', 100, true
WHERE NOT EXISTS (
  SELECT 1 FROM public.option_values
  WHERE list_id = 'c1111111-0000-4000-8000-000000000001' AND value = 'Pakkal Hold'
);
