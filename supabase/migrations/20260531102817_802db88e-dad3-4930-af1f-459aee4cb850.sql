
-- 1) Add new column rate_per_saree_base for Production Flow
INSERT INTO public.columns (table_id, key, label, data_type, sort_order, form_col_span, hidden)
SELECT '1bbef867-774b-484f-a3c9-5cea0d9de24d'::uuid, 'rate_per_saree_base', 'FOR 1 SAREE', 'number', 120, 1, false
WHERE NOT EXISTS (
  SELECT 1 FROM public.columns
  WHERE table_id = '1bbef867-774b-484f-a3c9-5cea0d9de24d'::uuid AND key = 'rate_per_saree_base'
);

-- 2) Relabel + reorder
UPDATE public.columns SET label='Date',                  sort_order=10  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='date';
UPDATE public.columns SET label='Weaver',                sort_order=20  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='weaver';
UPDATE public.columns SET label='Design',                sort_order=30  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='design';
UPDATE public.columns SET label='Yellow List (Bill No)', sort_order=40  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='bill_no';
UPDATE public.columns SET label='P.T (Page No)',         sort_order=50  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='pt_no';
UPDATE public.columns SET label='No of Saree (Pcs)',     sort_order=60  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='sarees';
UPDATE public.columns SET label='Kettu',                 sort_order=70  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='kettu';
UPDATE public.columns SET label='Kalli',                 sort_order=71  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='kali';
UPDATE public.columns SET label='Total Kalli',           sort_order=72  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='total_kali';
UPDATE public.columns SET label='Colours - Kalli',       sort_order=80  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='colour_alloc';
UPDATE public.columns SET label='Pakkal Details',        sort_order=90  WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='pakkal_details';
UPDATE public.columns SET label='PAVU VALUE (INR)',      sort_order=100 WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='rate_per_saree';
UPDATE public.columns SET label='ABOVE 78 SAREE',        sort_order=110, hidden=false WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='extra_rate';
UPDATE public.columns SET label='FOR 1 SAREE',           sort_order=120 WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d' AND key='rate_per_saree_base';

-- 3) Hide deprecated fields from form + table view
UPDATE public.columns SET hidden=true
WHERE table_id='1bbef867-774b-484f-a3c9-5cea0d9de24d'
  AND key IN ('extra_meters','extra_wages','bellu','total_amount','remarks');
