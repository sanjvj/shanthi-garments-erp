
-- Wipe existing Weaver Pay columns
DELETE FROM public.columns WHERE table_id = 'd109fd70-1b4d-482e-8618-353f5429aa9b';

-- Create option list for Type
INSERT INTO public.option_lists (id, name)
VALUES ('e1111111-0000-4000-8000-000000000010', 'WP Event Type')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.option_values (list_id, value, sort_order) VALUES
  ('e1111111-0000-4000-8000-000000000010', 'Delivery', 1),
  ('e1111111-0000-4000-8000-000000000010', 'Payment', 2)
ON CONFLICT DO NOTHING;

-- Insert new Weaver Pay columns
INSERT INTO public.columns (table_id, key, label, data_type, unit, options_list_id, sort_order, hidden) VALUES
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'sno',              'S.No',              'text',   NULL,  NULL, 1,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'date',             'Date',              'date',   NULL,  NULL, 2,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'type',             'Type',              'select', NULL,  'e1111111-0000-4000-8000-000000000010', 3,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'bill_no',          'Bill No',           'text',   NULL,  NULL, 4,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'pt_no',            'Page No',           'text',   NULL,  NULL, 5,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'weaver',           'Weaver',            'text',   NULL,  NULL, 6,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'design',           'Design',            'text',   NULL,  NULL, 7,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'sarees_delivered', 'Sarees Delivered',  'number', 'Pcs', NULL, 8,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'amount_paid',      'Amount Paid',       'number', '₹',   NULL, 9,  false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'method',           'Method',            'select', NULL,  'cf490f87-71f9-4d53-95c3-cdb050328a5f', 10, false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'txn_id',           'Txn ID',            'text',   NULL,  NULL, 11, false),
  ('d109fd70-1b4d-482e-8618-353f5429aa9b', 'remarks',          'Remarks',           'text',   NULL,  NULL, 12, false);
