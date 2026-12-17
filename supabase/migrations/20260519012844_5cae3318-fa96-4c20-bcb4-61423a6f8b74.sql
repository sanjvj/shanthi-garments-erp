-- Add Mills option list and mill column on Raw Yarn Stock
INSERT INTO public.option_lists (id, name) VALUES (gen_random_uuid(), 'Mills');

-- Shift existing columns after bill_no to make room for mill at sort_order=4
UPDATE public.columns SET sort_order = sort_order + 1
WHERE table_id = '8f0dafcf-1a4f-406a-80a3-fd4d6628821b' AND sort_order >= 4;

INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id)
VALUES (
  '8f0dafcf-1a4f-406a-80a3-fd4d6628821b',
  'mill',
  'Mill',
  'select',
  4,
  (SELECT id FROM public.option_lists WHERE name = 'Mills' LIMIT 1)
);