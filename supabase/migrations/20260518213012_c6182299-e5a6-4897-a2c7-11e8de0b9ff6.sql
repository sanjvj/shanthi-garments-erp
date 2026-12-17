DO $$
DECLARE
  size_table_id uuid;
BEGIN
  SELECT mt.id INTO size_table_id
  FROM module_tables mt
  JOIN modules m ON m.id = mt.module_id
  WHERE m.slug = 'size'
  ORDER BY mt.sort_order ASC
  LIMIT 1;

  IF size_table_id IS NULL THEN
    RAISE NOTICE 'No size module table found';
    RETURN;
  END IF;

  -- Remove old numeric finished column
  DELETE FROM columns WHERE table_id = size_table_id AND key = 'finished';

  -- Insert finished checkbox + finished_at timestamp
  INSERT INTO columns (table_id, key, label, data_type, unit, sort_order)
  VALUES
    (size_table_id, 'finished', 'Finished', 'checkbox', NULL, 100),
    (size_table_id, 'finished_at', 'Finished At', 'text', NULL, 101)
  ON CONFLICT DO NOTHING;
END $$;