
-- 1. Shared option lists
INSERT INTO public.option_lists (id, name) VALUES
  ('b1111111-0000-4000-8000-000000000001', 'Staff'),
  ('b1111111-0000-4000-8000-000000000002', 'Outsource Vendors')
ON CONFLICT (id) DO NOTHING;

-- 2. Dye: add Person column
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id, hidden) VALUES
  ('73b04753-5f7b-4df1-be0b-5d6989734f4e', 'person', 'Person', 'select', 25, 'b1111111-0000-4000-8000-000000000001', false);

-- 3. Sizing: add Person, Outsource Name, Outsource Amount
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id, unit, hidden) VALUES
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'person', 'Person', 'select', 25, 'b1111111-0000-4000-8000-000000000001', NULL, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'outsource_name', 'Outsource Name', 'select', 75, 'b1111111-0000-4000-8000-000000000002', NULL, false),
  ('4d720b99-c38d-4d65-89d3-321d85627274', 'outsource_amount', 'Outsource Amount', 'number', 76, NULL, '₹', false);

-- 4. Sizing: convert sizing1 / sizing2 from checkbox to amount (number ₹)
UPDATE public.columns
SET data_type = 'number', label = '1st Sizing Amount', unit = '₹'
WHERE table_id='4d720b99-c38d-4d65-89d3-321d85627274' AND key='sizing1';

UPDATE public.columns
SET data_type = 'number', label = '2nd Sizing Amount', unit = '₹'
WHERE table_id='4d720b99-c38d-4d65-89d3-321d85627274' AND key='sizing2';
