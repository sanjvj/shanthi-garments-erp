-- Create Sizing Remarks option list
INSERT INTO option_lists (id, name) VALUES ('a1b2c3d4-0002-4000-8000-000000000002', 'Sizing Remarks')
ON CONFLICT (id) DO NOTHING;

INSERT INTO option_values (list_id, value, sort_order) VALUES
  ('a1b2c3d4-0002-4000-8000-000000000002', 'Strong', 1),
  ('a1b2c3d4-0002-4000-8000-000000000002', 'Weak', 2)
ON CONFLICT DO NOTHING;

-- Wipe existing sizing data and columns to replace with new schema
DELETE FROM data_rows WHERE table_id = '4d720b99-c38d-4d65-89d3-321d85627274';
DELETE FROM columns
  WHERE table_id = '4d720b99-c38d-4d65-89d3-321d85627274'
    AND key NOT IN ('sno','date');

-- Add new columns (keeping sno + date)
INSERT INTO columns (table_id, key, label, data_type, unit, options_list_id, sort_order, hidden) VALUES
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'size',         'Size',         'text',     NULL,    NULL, 3,  false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'colour',       'Colour',       'text',     NULL,    NULL, 4,  false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'description',  'Description',  'text',     NULL,    NULL, 5,  false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'qty',          'Qty',          'number',   'Pcs',   NULL, 6,  false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'source',       'Source',       'select',   NULL,    'd4f69697-cd1e-49de-93f1-7194794737dd', 7, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'sizing1',      '1st Sizing',   'checkbox', NULL,    NULL, 8,  false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'sizing1_at',   '1st Sizing At','text',     NULL,    NULL, 9,  false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'sizing2',      '2nd Sizing',   'checkbox', NULL,    NULL, 10, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'sizing2_at',   '2nd Sizing At','text',     NULL,    NULL, 11, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'finished',     'Finished',     'number',   'Kettu', NULL, 12, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'remarks',      'Remarks',      'select',   NULL,    'a1b2c3d4-0002-4000-8000-000000000002', 13, false);
