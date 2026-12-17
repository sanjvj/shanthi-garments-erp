-- Drop old Sub-Category column from Production Flow
DELETE FROM public.columns
WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'yarn_subcat';

-- Reorder: weaver next to date, design after weaver, then totals/colours/kettu/kali
UPDATE public.columns SET sort_order = 3  WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'weaver';
UPDATE public.columns SET sort_order = 4  WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'design';
UPDATE public.columns SET sort_order = 7  WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'kettu';
UPDATE public.columns SET sort_order = 8  WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'kali';
UPDATE public.columns SET sort_order = 20 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'bill_no';
UPDATE public.columns SET sort_order = 21 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'pt_no';
UPDATE public.columns SET sort_order = 30 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'start_date';
UPDATE public.columns SET sort_order = 31 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'start_date_at';
UPDATE public.columns SET sort_order = 32 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'end_date';
UPDATE public.columns SET sort_order = 33 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'end_date_at';
UPDATE public.columns SET sort_order = 40 WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key = 'remarks';

-- New columns
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, hidden, unit, formula, options_list_id) VALUES
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'total_kali',    'Total Kali',     'formula',     5,  false, 'Kali',  'kettu * 60 + kali', NULL),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'colour_alloc',  'Colours · Kali', 'color_alloc', 6,  false, NULL,    NULL,                '3e9778f1-a658-49c4-930d-74024c1e7d53'),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'bellu',         'Bellu',          'number',      9,  false, NULL,    NULL,                NULL),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'sarees',        'No. of Sarees',  'number',      10, false, 'Pcs',   NULL,                NULL),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'pakkal_yarns',  'Pakkal Yarns',   'number',      11, false, 'Yarns', NULL,                NULL),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'pakkal_meter',  'Pakkal Meter',   'number',      12, false, 'm',     NULL,                NULL);

-- Clean up legacy yarn_subcat values from existing rows
UPDATE public.data_rows
SET values = values - 'yarn_subcat'
WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d' AND values ? 'yarn_subcat';