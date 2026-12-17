UPDATE public.option_values SET value='Inward' WHERE value='INWARD';
UPDATE public.option_values SET value='Inward + Payment' WHERE value='INWARD + Payment';

UPDATE public.columns SET label='Sarees Inward'
WHERE key='sarees_delivered'
  AND table_id IN (
    SELECT mt.id FROM public.module_tables mt
    JOIN public.modules m ON m.id=mt.module_id WHERE m.slug='wp'
  );

UPDATE public.data_rows
SET values = jsonb_set(values, '{type}', '"Inward + Payment"')
WHERE values->>'type' = 'Delivery + Payment'
  AND table_id IN (
    SELECT mt.id FROM public.module_tables mt
    JOIN public.modules m ON m.id=mt.module_id WHERE m.slug='wp'
  );

UPDATE public.data_rows
SET values = jsonb_set(values, '{type}', '"Inward"')
WHERE values->>'type' = 'Delivery'
  AND table_id IN (
    SELECT mt.id FROM public.module_tables mt
    JOIN public.modules m ON m.id=mt.module_id WHERE m.slug='wp'
  );