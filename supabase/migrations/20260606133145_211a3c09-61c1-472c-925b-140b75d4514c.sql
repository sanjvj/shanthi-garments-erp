
-- 1) New Dispatch module + table marker for permissions
INSERT INTO public.modules (id, slug, name, icon, color, sort_order, hidden)
VALUES ('d0d0d0d0-0000-4000-8000-000000000001', 'disp', 'Dispatch', '🚚', NULL, 75, false)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.module_tables (id, module_id, name, sort_order)
VALUES ('d0d0d0d0-0000-4000-8000-000000000002', 'd0d0d0d0-0000-4000-8000-000000000001', 'Dispatches', 0)
ON CONFLICT (id) DO NOTHING;

-- 2) Company settings (singleton)
CREATE TABLE IF NOT EXISTS public.company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Sangai / Shanthi Garments',
  tagline text DEFAULT 'SAREES · NIGHTIES · INSKIRTS · WHOLESALE',
  address text DEFAULT '',
  city text DEFAULT '',
  state text DEFAULT 'Tamil Nadu',
  state_code text DEFAULT '33',
  gstin text DEFAULT '',
  phone text DEFAULT '',
  email text DEFAULT '',
  logo_url text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.company_settings TO authenticated;
GRANT ALL ON public.company_settings TO service_role;
ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read company_settings" ON public.company_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "admin write company_settings" ON public.company_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
INSERT INTO public.company_settings (name) VALUES ('Sangai / Shanthi Garments')
  ON CONFLICT DO NOTHING;

-- 3) Dispatches header table
CREATE TABLE public.dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_no text NOT NULL UNIQUE,
  dispatch_date date NOT NULL DEFAULT CURRENT_DATE,
  order_row_id uuid NOT NULL,
  order_no text,
  buyer_name text,
  buyer_gstin text,
  buyer_state text,
  buyer_city text,
  buyer_address text,
  buyer_phone text,
  agent_name text,
  payment_terms text,
  invoice_no text,
  invoice_date date,
  dispatch_type text,
  transport_courier text,
  lr_awb_no text,
  vehicle_no text,
  driver_contact text,
  expected_delivery_date date,
  packed_by text,
  checked_by text,
  authorised_by text,
  dispatched_by text,
  dispatch_time text,
  total_qty numeric NOT NULL DEFAULT 0,
  total_bundles numeric NOT NULL DEFAULT 0,
  total_amount numeric NOT NULL DEFAULT 0,
  discount numeric NOT NULL DEFAULT 0,
  taxable_value numeric NOT NULL DEFAULT 0,
  cgst numeric NOT NULL DEFAULT 0,
  sgst numeric NOT NULL DEFAULT 0,
  igst numeric NOT NULL DEFAULT 0,
  freight numeric NOT NULL DEFAULT 0,
  round_off numeric NOT NULL DEFAULT 0,
  net_amount numeric NOT NULL DEFAULT 0,
  packing_checklist jsonb NOT NULL DEFAULT '{}'::jsonb,
  special_instructions text,
  goods_received_date date,
  received_by text,
  payment_followup_date date,
  balance_amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'dispatched',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dispatches TO authenticated;
GRANT ALL ON public.dispatches TO service_role;
ALTER TABLE public.dispatches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read dispatches" ON public.dispatches FOR SELECT TO authenticated USING (true);
CREATE POLICY "edit dispatches" ON public.dispatches FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin') OR EXISTS (
      SELECT 1 FROM public.user_module_permissions ump
      WHERE ump.user_id = auth.uid()
        AND ump.module_id = 'd0d0d0d0-0000-4000-8000-000000000001'
        AND ump.permission = 'edit'
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR EXISTS (
      SELECT 1 FROM public.user_module_permissions ump
      WHERE ump.user_id = auth.uid()
        AND ump.module_id = 'd0d0d0d0-0000-4000-8000-000000000001'
        AND ump.permission = 'edit'
    )
  );

CREATE TRIGGER update_dispatches_updated_at BEFORE UPDATE ON public.dispatches
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 4) Dispatch items
CREATE TABLE public.dispatch_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_id uuid NOT NULL REFERENCES public.dispatches(id) ON DELETE CASCADE,
  line_no int NOT NULL DEFAULT 1,
  product_category text,
  design text,
  color text,
  size text,
  bundle numeric NOT NULL DEFAULT 0,
  qty numeric NOT NULL DEFAULT 0,
  rate numeric NOT NULL DEFAULT 0,
  amount numeric NOT NULL DEFAULT 0,
  checked boolean NOT NULL DEFAULT false,
  remarks text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.dispatch_items TO authenticated;
GRANT ALL ON public.dispatch_items TO service_role;
ALTER TABLE public.dispatch_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read dispatch_items" ON public.dispatch_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "edit dispatch_items" ON public.dispatch_items FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin') OR EXISTS (
      SELECT 1 FROM public.user_module_permissions ump
      WHERE ump.user_id = auth.uid()
        AND ump.module_id = 'd0d0d0d0-0000-4000-8000-000000000001'
        AND ump.permission = 'edit'
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR EXISTS (
      SELECT 1 FROM public.user_module_permissions ump
      WHERE ump.user_id = auth.uid()
        AND ump.module_id = 'd0d0d0d0-0000-4000-8000-000000000001'
        AND ump.permission = 'edit'
    )
  );

CREATE INDEX dispatch_items_dispatch_id_idx ON public.dispatch_items(dispatch_id);

-- 5) Commit function — deduct from inventory and mark order dispatched
CREATE OR REPLACE FUNCTION public.dispatch_commit(_dispatch_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dispatch public.dispatches%ROWTYPE;
  v_inv_table_id uuid := 'b6263878-99bf-4c12-9a3c-428481717a9e';
  v_item RECORD;
  v_max_sort int;
BEGIN
  SELECT * INTO v_dispatch FROM public.dispatches WHERE id = _dispatch_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Dispatch not found'; END IF;

  -- remove any prior inventory rows tagged with this dispatch
  DELETE FROM public.data_rows
   WHERE table_id = v_inv_table_id
     AND values ->> 'dispatch_id' = _dispatch_id::text;

  SELECT COALESCE(MAX(sort_order), 0) INTO v_max_sort
    FROM public.data_rows WHERE table_id = v_inv_table_id;

  FOR v_item IN
    SELECT * FROM public.dispatch_items WHERE dispatch_id = _dispatch_id
  LOOP
    v_max_sort := v_max_sort + 1;
    INSERT INTO public.data_rows (table_id, values, sort_order, created_by)
    VALUES (
      v_inv_table_id,
      jsonb_build_object(
        'date', to_char(v_dispatch.dispatch_date, 'YYYY-MM-DD'),
        'design', COALESCE(v_item.design, ''),
        'color_item', COALESCE(v_item.color, ''),
        'stage', 'Dispatched',
        'qty', v_item.qty,
        'out_qty', v_item.qty,
        'in_qty', 0,
        'remarks', 'Dispatch ' || v_dispatch.dispatch_no || COALESCE(' / ' || v_dispatch.buyer_name, ''),
        'dispatch_id', _dispatch_id::text,
        'dispatch_no', v_dispatch.dispatch_no
      ),
      v_max_sort,
      v_dispatch.created_by
    );
  END LOOP;

  -- mark the originating order row as Dispatched (best-effort: only if 'status' exists)
  UPDATE public.data_rows
     SET values = jsonb_set(values, '{status}', '"Dispatched"'::jsonb, true),
         updated_at = now()
   WHERE id = v_dispatch.order_row_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.dispatch_revert(_dispatch_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv_table_id uuid := 'b6263878-99bf-4c12-9a3c-428481717a9e';
  v_order uuid;
BEGIN
  SELECT order_row_id INTO v_order FROM public.dispatches WHERE id = _dispatch_id;
  DELETE FROM public.data_rows
   WHERE table_id = v_inv_table_id
     AND values ->> 'dispatch_id' = _dispatch_id::text;
  IF v_order IS NOT NULL THEN
    UPDATE public.data_rows
       SET values = jsonb_set(values, '{status}', '"Pending"'::jsonb, true),
           updated_at = now()
     WHERE id = v_order;
  END IF;
END;
$$;

-- 6) Public lookup for tracking portal — returns ONLY safe fields
CREATE OR REPLACE FUNCTION public.public_lookup_dispatch(_ref text)
RETURNS TABLE (
  dispatch_no text,
  order_no text,
  buyer_name text,
  buyer_city text,
  dispatch_date date,
  status text,
  dispatch_type text,
  transport_courier text,
  lr_awb_no text,
  expected_delivery_date date,
  goods_received_date date,
  total_qty numeric,
  items_summary text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT d.dispatch_no, d.order_no, d.buyer_name, d.buyer_city, d.dispatch_date,
         d.status, d.dispatch_type, d.transport_courier, d.lr_awb_no,
         d.expected_delivery_date, d.goods_received_date, d.total_qty,
         (
           SELECT string_agg(coalesce(di.design,'') || ' ' || coalesce(di.color,'') || ' x ' || di.qty::text, ', ')
           FROM public.dispatch_items di WHERE di.dispatch_id = d.id
         ) AS items_summary
  FROM public.dispatches d
  WHERE d.dispatch_no = _ref OR d.order_no = _ref
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.public_lookup_dispatch(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_commit(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_revert(uuid) TO authenticated;
