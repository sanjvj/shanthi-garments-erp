
DO $$
DECLARE
  v_table_id uuid;
  v_list_id uuid;
BEGIN
  SELECT mt.id INTO v_table_id
  FROM module_tables mt
  JOIN modules m ON m.id = mt.module_id
  WHERE m.slug = 'dye'
  LIMIT 1;

  -- Create Dye Status option list if missing
  SELECT id INTO v_list_id FROM option_lists WHERE name = 'Dye Status' LIMIT 1;
  IF v_list_id IS NULL THEN
    INSERT INTO option_lists (name) VALUES ('Dye Status') RETURNING id INTO v_list_id;
    INSERT INTO option_values (list_id, value, sort_order, is_active) VALUES
      (v_list_id, 'Work in Progress', 1, true),
      (v_list_id, '1st Process', 2, true),
      (v_list_id, '2nd Process', 3, true),
      (v_list_id, '3rd Process', 4, true),
      (v_list_id, 'Finished', 5, true);
  END IF;

  -- Add status column if missing
  IF NOT EXISTS (SELECT 1 FROM columns WHERE table_id = v_table_id AND key = 'status') THEN
    INSERT INTO columns (table_id, key, label, data_type, options_list_id, sort_order, hidden)
    VALUES (v_table_id, 'status', 'Status', 'select', v_list_id, 100, false);
  ELSE
    UPDATE columns SET label = 'Status', data_type = 'select', options_list_id = v_list_id, hidden = false
    WHERE table_id = v_table_id AND key = 'status';
  END IF;

  -- Reorder columns. Visible defaults get 10..130; hidden-by-default columns get 200+.
  UPDATE columns SET sort_order = 10  WHERE table_id = v_table_id AND key = 'date';
  UPDATE columns SET sort_order = 20  WHERE table_id = v_table_id AND key = 'main_category';
  UPDATE columns SET sort_order = 30  WHERE table_id = v_table_id AND key = 'colour';
  UPDATE columns SET sort_order = 40  WHERE table_id = v_table_id AND key = 'yellow_list';
  UPDATE columns SET sort_order = 50  WHERE table_id = v_table_id AND key = 'qty';
  UPDATE columns SET sort_order = 60  WHERE table_id = v_table_id AND key = 'finished';
  UPDATE columns SET sort_order = 70  WHERE table_id = v_table_id AND key = 'out_type';
  UPDATE columns SET sort_order = 80  WHERE table_id = v_table_id AND key = 'outsource_name';
  UPDATE columns SET sort_order = 90  WHERE table_id = v_table_id AND key = 'person';
  UPDATE columns SET sort_order = 100 WHERE table_id = v_table_id AND key = 'status';
  UPDATE columns SET sort_order = 110, label = 'Rate / Kettu' WHERE table_id = v_table_id AND key = 'rate';
  UPDATE columns SET sort_order = 120 WHERE table_id = v_table_id AND key = 'total_amount';
  UPDATE columns SET sort_order = 130 WHERE table_id = v_table_id AND key = 'remarks';

  -- Hidden-by-default (still togglable from Columns menu) — placed after visible ones
  UPDATE columns SET sort_order = 200 WHERE table_id = v_table_id AND key = 'sno';
  UPDATE columns SET sort_order = 210 WHERE table_id = v_table_id AND key = 'process';
  UPDATE columns SET sort_order = 220 WHERE table_id = v_table_id AND key = 'day1';
  UPDATE columns SET sort_order = 230 WHERE table_id = v_table_id AND key = 'day2';
  UPDATE columns SET sort_order = 240 WHERE table_id = v_table_id AND key = 'day3';
  UPDATE columns SET sort_order = 250 WHERE table_id = v_table_id AND key = 'outsource_amount';
  UPDATE columns SET sort_order = 260 WHERE table_id = v_table_id AND key = 'line_total';
END $$;
