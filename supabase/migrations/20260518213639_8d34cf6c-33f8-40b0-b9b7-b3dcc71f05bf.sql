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
  IF size_table_id IS NULL THEN RETURN; END IF;

  -- Reorder: remarks after finished/finished_at
  UPDATE columns SET sort_order = 102 WHERE table_id = size_table_id AND key = 'remarks';

  -- Remove any prior versions
  DELETE FROM columns WHERE table_id = size_table_id AND key IN ('close_t','finish_t','weak_pct');

  -- Hidden formula columns powering the KPIs
  INSERT INTO columns (table_id, key, label, data_type, unit, formula, sort_order, hidden) VALUES
    (size_table_id, 'close_t',  'Close Time',  'formula', 'Hrs', 'HOURS_BETWEEN(sizing1_at, sizing2_at)',  200, true),
    (size_table_id, 'finish_t', 'Finish Time', 'formula', 'Hrs', 'HOURS_BETWEEN(sizing1_at, finished_at)', 201, true),
    (size_table_id, 'weak_pct', 'Weak %',      'formula', '%',   'PCT_EQ(remarks, "Weak")',                202, true);
END $$;