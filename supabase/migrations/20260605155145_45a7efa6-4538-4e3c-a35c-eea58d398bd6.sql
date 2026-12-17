
-- Order Source list for Agent/Direct
INSERT INTO option_lists (id, name) VALUES ('a1b2c3d4-0010-4000-8000-000000000010', 'Order Source')
ON CONFLICT (id) DO NOTHING;

INSERT INTO option_values (list_id, value, sort_order) VALUES
  ('a1b2c3d4-0010-4000-8000-000000000010', 'Direct', 1),
  ('a1b2c3d4-0010-4000-8000-000000000010', 'Agent', 2)
ON CONFLICT DO NOTHING;

-- Find the Orders table id
DO $$
DECLARE
  t_id uuid;
  src_list uuid := 'a1b2c3d4-0010-4000-8000-000000000010';
BEGIN
  SELECT mt.id INTO t_id
  FROM module_tables mt JOIN modules m ON m.id=mt.module_id
  WHERE m.slug='ord' AND mt.name='Orders' LIMIT 1;

  -- Relabel existing columns
  UPDATE columns SET label='Buyer Name', sort_order=4 WHERE table_id=t_id AND key='customer_name';
  UPDATE columns SET label='Name & Contact No', sort_order=10 WHERE table_id=t_id AND key='customer_phone';
  UPDATE columns SET label='Address', sort_order=9 WHERE table_id=t_id AND key='customer_address';
  UPDATE columns SET label='GST IN', sort_order=6 WHERE table_id=t_id AND key='gstin';
  UPDATE columns SET label='Total', sort_order=13 WHERE table_id=t_id AND key='amount';
  UPDATE columns SET sort_order=14 WHERE table_id=t_id AND key='status';
  UPDATE columns SET sort_order=15 WHERE table_id=t_id AND key='remarks';
  UPDATE columns SET sort_order=12 WHERE table_id=t_id AND key='items';

  -- Hide unused legacy fields
  UPDATE columns SET hidden=true WHERE table_id=t_id AND key IN ('state','dispatched_through','destination','payment_mode');

  -- Add new columns if not present
  INSERT INTO columns (table_id, key, label, data_type, sort_order, form_col_span)
  SELECT t_id, 'city', 'City', 'text', 5, 1
  WHERE NOT EXISTS (SELECT 1 FROM columns WHERE table_id=t_id AND key='city');

  INSERT INTO columns (table_id, key, label, data_type, sort_order, options_list_id, form_col_span)
  SELECT t_id, 'order_source', 'Agent / Direct', 'select', 7, src_list, 1
  WHERE NOT EXISTS (SELECT 1 FROM columns WHERE table_id=t_id AND key='order_source');

  INSERT INTO columns (table_id, key, label, data_type, sort_order, form_col_span)
  SELECT t_id, 'agent_name', 'Agent Name', 'text', 8, 1
  WHERE NOT EXISTS (SELECT 1 FROM columns WHERE table_id=t_id AND key='agent_name');

  INSERT INTO columns (table_id, key, label, data_type, sort_order, form_col_span)
  SELECT t_id, 'transport', 'Transport', 'text', 11, 1
  WHERE NOT EXISTS (SELECT 1 FROM columns WHERE table_id=t_id AND key='transport');

  INSERT INTO columns (table_id, key, label, data_type, sort_order, formula, form_col_span)
  SELECT t_id, 'gst_amount', 'GST 5%', 'formula', 16, 'amount * 0.05', 1
  WHERE NOT EXISTS (SELECT 1 FROM columns WHERE table_id=t_id AND key='gst_amount');

  INSERT INTO columns (table_id, key, label, data_type, sort_order, formula, form_col_span)
  SELECT t_id, 'net_value', 'Net Value', 'formula', 17, 'amount + amount * 0.05', 1
  WHERE NOT EXISTS (SELECT 1 FROM columns WHERE table_id=t_id AND key='net_value');
END $$;
