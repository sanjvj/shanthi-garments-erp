
-- Hide legacy single-value columns
UPDATE public.columns SET hidden = true
WHERE table_id = 'c1d2e3f4-0002-4000-8000-000000000002'
  AND key IN ('design','color','qty','rate');

-- Add new multi-entry items column
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, options_list_id, form_col_span)
VALUES (
  'c1d2e3f4-0002-4000-8000-000000000002',
  'items',
  'Items',
  'ord_items',
  12,
  '11111111-aaaa-4000-8000-000000000001',
  2
);

-- Update amount formula to total all item lines
UPDATE public.columns
SET formula = 'ITEMS_SUM(items)'
WHERE table_id = 'c1d2e3f4-0002-4000-8000-000000000002'
  AND key = 'amount';
