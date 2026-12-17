
-- Payment Mode option list
INSERT INTO public.option_lists (id, name)
VALUES ('a2b3c4d5-0001-4000-8000-000000000001', 'Payment Mode')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.option_values (list_id, value, sort_order) VALUES
('a2b3c4d5-0001-4000-8000-000000000001', 'Cash', 1),
('a2b3c4d5-0001-4000-8000-000000000001', 'Credit', 2)
ON CONFLICT DO NOTHING;

-- Orders module
INSERT INTO public.modules (id, name, slug, icon, color, sort_order, hidden)
VALUES ('c1d2e3f4-0001-4000-8000-000000000001', 'Orders', 'ord', '🧾', '#9b4423', 65, false)
ON CONFLICT (id) DO NOTHING;

-- Orders table
INSERT INTO public.module_tables (id, module_id, name, sort_order)
VALUES ('c1d2e3f4-0002-4000-8000-000000000002', 'c1d2e3f4-0001-4000-8000-000000000001', 'Orders', 1)
ON CONFLICT (id) DO NOTHING;

-- Columns
INSERT INTO public.columns (table_id, key, label, data_type, options_list_id, sort_order, formula) VALUES
('c1d2e3f4-0002-4000-8000-000000000002', 'sno', 'S.No', 'text', NULL, 1, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'date', 'Date', 'date', NULL, 2, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'order_no', 'Order No', 'text', NULL, 3, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'customer_name', 'Customer Name', 'text', NULL, 4, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'customer_phone', 'Phone', 'text', NULL, 5, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'customer_address', 'Address', 'text', NULL, 6, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'state', 'State', 'text', NULL, 7, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'gstin', 'GSTIN/UIN', 'text', NULL, 8, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'dispatched_through', 'Dispatched Through', 'text', NULL, 9, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'destination', 'Destination', 'text', NULL, 10, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'payment_mode', 'Payment Mode', 'select', 'a2b3c4d5-0001-4000-8000-000000000001', 11, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'design', 'Design', 'select', '11111111-aaaa-4000-8000-000000000001', 12, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'color', 'Color', 'select', '3e9778f1-a658-49c4-930d-74024c1e7d53', 13, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'qty', 'Quantity', 'number', NULL, 14, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'rate', 'Rate', 'number', NULL, 15, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'amount', 'Amount', 'formula', NULL, 16, 'qty*rate'),
('c1d2e3f4-0002-4000-8000-000000000002', 'status', 'Status', 'select', 'c7f02a29-2434-4e6d-920f-af0a1b49dfda', 17, NULL),
('c1d2e3f4-0002-4000-8000-000000000002', 'remarks', 'Remarks', 'text', NULL, 18, NULL)
ON CONFLICT DO NOTHING;

-- KPIs
INSERT INTO public.kpis (module_id, label, formula, unit, color, sort_order) VALUES
('c1d2e3f4-0001-4000-8000-000000000001', 'Total Orders', 'COUNT_DISTINCT(order_no)', NULL, '#1e3a5f', 1),
('c1d2e3f4-0001-4000-8000-000000000001', 'Sarees Sold', 'SUM(qty)', 'Pcs', '#0F6E56', 2),
('c1d2e3f4-0001-4000-8000-000000000001', 'Revenue', 'SUM(amount)', '₹', '#9b4423', 3),
('c1d2e3f4-0001-4000-8000-000000000001', 'Customers', 'COUNT_DISTINCT(customer_phone)', NULL, '#3b6fa0', 4),
('c1d2e3f4-0001-4000-8000-000000000001', 'Line Items', 'COUNT()', NULL, '#C05420', 5);
