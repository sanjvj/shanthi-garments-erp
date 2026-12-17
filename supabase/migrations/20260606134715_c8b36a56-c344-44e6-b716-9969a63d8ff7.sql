
INSERT INTO public.columns (table_id, key, label, data_type, unit, formula, options_list_id, sort_order, role_badge, hidden, form_col_span)
VALUES
 ('d0d0d0d0-0000-4000-8000-000000000002','sno','S.No','text',NULL,NULL,NULL,1,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','date','Date','date',NULL,NULL,NULL,2,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','dispatch_no','Dispatch No','text',NULL,NULL,NULL,3,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','order_no','Order No','text',NULL,NULL,NULL,4,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','buyer_name','Buyer Name','text',NULL,NULL,NULL,5,NULL,false,2),
 ('d0d0d0d0-0000-4000-8000-000000000002','city','City','text',NULL,NULL,NULL,6,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','design','Design','select',NULL,NULL,'11111111-aaaa-4000-8000-000000000001',7,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','color','Color','select',NULL,NULL,'3e9778f1-a658-49c4-930d-74024c1e7d53',8,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','qty','Quantity','number',NULL,NULL,NULL,9,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','rate','Rate','number',NULL,NULL,NULL,10,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','amount','Amount','formula',NULL,'qty * rate',NULL,11,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','transport','Transport','text',NULL,NULL,NULL,12,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','lr_no','LR / AWB No','text',NULL,NULL,NULL,13,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','status','Status','select',NULL,NULL,'c7f02a29-2434-4e6d-920f-af0a1b49dfda',14,NULL,false,1),
 ('d0d0d0d0-0000-4000-8000-000000000002','remarks','Remarks','text',NULL,NULL,NULL,15,NULL,false,2);
