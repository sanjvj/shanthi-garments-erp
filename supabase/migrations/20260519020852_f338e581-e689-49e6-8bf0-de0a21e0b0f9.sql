
-- Inventory: redesign columns and KPIs
DELETE FROM public.columns WHERE table_id='b6263878-99bf-4c12-9a3c-428481717a9e' AND key IN ('item','colour','design','sno','in_qty','out_qty','balance');

INSERT INTO public.columns (table_id, key, label, data_type, unit, sort_order, formula, options_list_id) VALUES
('b6263878-99bf-4c12-9a3c-428481717a9e','sno','S.No','text',NULL,1,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','date','Date','date',NULL,2,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','design','Design Category','select',NULL,3,NULL,'11111111-aaaa-4000-8000-000000000001'),
('b6263878-99bf-4c12-9a3c-428481717a9e','color_item','Color / Item','text',NULL,4,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','stage','Stage','select',NULL,5,NULL,'bf83103b-d1ca-414f-a42b-1bbbb907c544'),
('b6263878-99bf-4c12-9a3c-428481717a9e','weaver','Weaver Holding','select',NULL,6,NULL,'11111111-aaaa-4000-8000-000000000003'),
('b6263878-99bf-4c12-9a3c-428481717a9e','qty','Qty','number','Pcs',7,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','in_qty','Stock In','number','Pcs',8,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','out_qty','Stock Out','number','Pcs',9,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','remarks','Remarks','text',NULL,10,NULL,NULL),
('b6263878-99bf-4c12-9a3c-428481717a9e','balance','Balance','formula','Pcs',11,'RUNNING_BALANCE(in_qty, out_qty)',NULL);

-- Replace KPIs
DELETE FROM public.kpis WHERE module_id='484423e2-4ccc-40d3-a202-351fe241e3c1';
INSERT INTO public.kpis (module_id, label, formula, unit, color, sort_order) VALUES
('484423e2-4ccc-40d3-a202-351fe241e3c1','Total Stock In','SUM(in_qty)','Pcs','#0F6E56',1),
('484423e2-4ccc-40d3-a202-351fe241e3c1','Total Stock Out','SUM(out_qty)','Pcs','#C05420',2),
('484423e2-4ccc-40d3-a202-351fe241e3c1','Net Balance','RUNNING_BALANCE(in_qty,out_qty)','Pcs','#0E9490',3),
('484423e2-4ccc-40d3-a202-351fe241e3c1','Design Categories','COUNT_DISTINCT(design)',NULL,'#1e3a5f',4),
('484423e2-4ccc-40d3-a202-351fe241e3c1','Weavers Holding','COUNT_DISTINCT(weaver)',NULL,'#3b6fa0',5);
