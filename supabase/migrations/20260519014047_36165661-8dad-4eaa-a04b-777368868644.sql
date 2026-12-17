
-- Production Flow: redesign columns + KPIs

-- 1) Create option lists for Design, Yarn Sub-Category, Weavers (if missing)
INSERT INTO public.option_lists (id, name)
VALUES
  ('11111111-aaaa-4000-8000-000000000001', 'Designs'),
  ('11111111-aaaa-4000-8000-000000000002', 'Yarn Sub-Category'),
  ('11111111-aaaa-4000-8000-000000000003', 'Weavers')
ON CONFLICT (id) DO NOTHING;

-- 2) Wipe existing PF columns and recreate
DELETE FROM public.columns WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d';

INSERT INTO public.columns (table_id, key, label, data_type, unit, options_list_id, formula, sort_order, hidden)
VALUES
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'sno',          'S.No',          'text',     NULL,  NULL, NULL, 1, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'date',         'Date',          'date',     NULL,  NULL, NULL, 2, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'design',       'Design',        'select',   NULL,  '11111111-aaaa-4000-8000-000000000001', NULL, 3, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'yarn_subcat',  'Sub-Category',  'select',   NULL,  '11111111-aaaa-4000-8000-000000000002', NULL, 4, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'kettu',        'Kettu',         'number',   'm',   NULL, NULL, 5, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'kali',         'Kali',          'number',   'mm',  NULL, NULL, 6, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'weaver',       'Weaver',        'select',   NULL,  '11111111-aaaa-4000-8000-000000000003', NULL, 7, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'bill_no',      'Yellow List (Bill No)', 'text', NULL, NULL, NULL, 8, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'pt_no',        'PT (Page No)',  'text',     NULL,  NULL, NULL, 9, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'start_date',   'Start Date',    'checkbox', NULL,  NULL, NULL, 10, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'start_date_at','Start At',      'text',     NULL,  NULL, NULL, 11, true),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'end_date',     'End Date',      'checkbox', NULL,  NULL, NULL, 12, false),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'end_date_at',  'End At',        'text',     NULL,  NULL, NULL, 13, true),
  ('1bbef867-774b-484f-a3c9-5cea0d9de24d', 'remarks',      'Remarks',       'formula',  NULL,  NULL, 'STATUS_FROM_DATES(start_date_at, end_date_at)', 14, false);

-- 3) Rebuild KPIs
DELETE FROM public.kpis WHERE module_id = 'b3a5ba23-4505-47ee-94ae-79a6726df1bf';

INSERT INTO public.kpis (module_id, label, formula, unit, color, sort_order)
VALUES
  ('b3a5ba23-4505-47ee-94ae-79a6726df1bf', 'Total Orders',   'COUNT()',                                       NULL,    '#1e3a5f', 1),
  ('b3a5ba23-4505-47ee-94ae-79a6726df1bf', 'In Progress',    'COUNT_ONLY_FIRST(start_date_at, end_date_at)',  NULL,    '#C58A1A', 2),
  ('b3a5ba23-4505-47ee-94ae-79a6726df1bf', 'Completed',      'COUNT_BOTH(start_date_at, end_date_at)',        NULL,    '#0F6E56', 3),
  ('b3a5ba23-4505-47ee-94ae-79a6726df1bf', 'Yellow List',    'COUNT_FILLED(bill_no)',                         'With Bill No', '#B8860B', 4),
  ('b3a5ba23-4505-47ee-94ae-79a6726df1bf', 'Avg Completion', 'AVG_DAYS_BETWEEN(start_date_at, end_date_at)',  'Days',  '#3b6fa0', 5);
