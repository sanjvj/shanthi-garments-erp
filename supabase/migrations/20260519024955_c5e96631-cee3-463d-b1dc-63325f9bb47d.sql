
-- Weaver Pay schema upgrade
DO $$
DECLARE
  v_table_id uuid := 'd109fd70-1b4d-482e-8618-353f5429aa9b';
  v_module_id uuid := 'f7292704-68bc-45b9-8da3-587b09a5eb4c';
  v_weavers uuid := '11111111-aaaa-4000-8000-000000000003';
  v_designs uuid := '11111111-aaaa-4000-8000-000000000001';
  v_methods uuid;
BEGIN
  -- Payment Methods option list
  INSERT INTO option_lists (name) VALUES ('Payment Methods') RETURNING id INTO v_methods;
  INSERT INTO option_values (list_id, value, sort_order) VALUES
    (v_methods, 'Cash', 0),
    (v_methods, 'UPI', 1),
    (v_methods, 'Cheque', 2);

  -- Convert weaver/design columns to selects bound to existing lists
  UPDATE columns SET data_type='select', options_list_id=v_weavers
    WHERE table_id=v_table_id AND key='weaver';
  UPDATE columns SET data_type='select', options_list_id=v_designs
    WHERE table_id=v_table_id AND key='design';

  -- Rebalance formula: balance = total_due - advance - paid
  UPDATE columns SET formula='amount - advance - paid'
    WHERE table_id=v_table_id AND key='balance';

  -- Relabel
  UPDATE columns SET label='Total Due'   WHERE table_id=v_table_id AND key='amount';
  UPDATE columns SET label='Amount Paid' WHERE table_id=v_table_id AND key='paid';
  UPDATE columns SET label='Job ID'      WHERE table_id=v_table_id AND key='job_id';

  -- Bump sort_order to make room for job_id at position 4
  UPDATE columns SET sort_order = sort_order + 10
    WHERE table_id=v_table_id AND sort_order >= 4;

  -- Insert new columns
  INSERT INTO columns (table_id, key, label, data_type, unit, options_list_id, formula, sort_order) VALUES
    (v_table_id, 'job_id',    'Job ID',    'text',    NULL, NULL,      NULL, 4),
    (v_table_id, 'advance',   'Advance',   'number',  '₹',  NULL,      NULL, 19),
    (v_table_id, 'paid_date', 'Paid Date', 'date',    NULL, NULL,      NULL, 22),
    (v_table_id, 'method',    'Method',    'select',  NULL, v_methods, NULL, 23),
    (v_table_id, 'txn_id',    'Txn ID',    'text',    NULL, NULL,      NULL, 24),
    (v_table_id, 'remarks',   'Remarks',   'text',    NULL, NULL,      NULL, 25);

  -- KPI updates
  UPDATE kpis SET label='Total Due' WHERE module_id=v_module_id AND formula='SUM(amount)';
  INSERT INTO kpis (module_id, label, formula, unit, color, sort_order) VALUES
    (v_module_id, 'Total Advance', 'SUM(advance)', '₹', '#7A5C2E', 2);
  UPDATE kpis SET sort_order=3 WHERE module_id=v_module_id AND formula='SUM(paid)';
  UPDATE kpis SET sort_order=4 WHERE module_id=v_module_id AND formula='SUM(balance)';
END $$;
