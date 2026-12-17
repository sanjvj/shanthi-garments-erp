UPDATE columns SET hidden = false, sort_order = 50
WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal')
  AND key = 'bellu_type';

UPDATE columns SET sort_order = 10 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='date';
UPDATE columns SET sort_order = 20 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='weaver';
UPDATE columns SET sort_order = 30 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='design';
UPDATE columns SET sort_order = 40 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='bill_no';
UPDATE columns SET sort_order = 60 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='pakkal_sets';
UPDATE columns SET sort_order = 70 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='pt_no';
UPDATE columns SET sort_order = 80 WHERE table_id IN (SELECT mt.id FROM module_tables mt JOIN modules m ON mt.module_id=m.id WHERE m.slug='pakkal') AND key='delivery_bill_no';