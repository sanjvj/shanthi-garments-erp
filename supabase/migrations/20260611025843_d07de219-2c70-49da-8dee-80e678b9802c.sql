-- Read-only token check: no UPDATE, safe for read-only transactions
CREATE OR REPLACE FUNCTION public.qe__check_token(_token uuid)
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT user_id FROM public.quick_entry_sessions
   WHERE token = _token AND expires_at > now();
$$;

-- qe_list_modules: use read-only check (no session UPDATE)
CREATE OR REPLACE FUNCTION public.qe_list_modules(_token uuid)
RETURNS TABLE(module_id uuid, module_name text, module_slug text, module_icon text, module_color text, table_id uuid, table_name text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
BEGIN
  v_user := public.qe__check_token(_token);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Session expired. Please sign in again.';
  END IF;
  RETURN QUERY
  SELECT m.id, m.name, m.slug, m.icon, m.color, mt.id, mt.name
    FROM public.modules m
    JOIN public.module_tables mt ON mt.module_id = m.id
   WHERE m.hidden = false
     AND public.get_module_permission(v_user, m.id) = 'edit'
   ORDER BY m.sort_order, m.name, mt.sort_order, mt.name;
END;
$$;

-- qe_list_columns: use read-only check (no session UPDATE)
CREATE OR REPLACE FUNCTION public.qe_list_columns(_token uuid, _table_id uuid)
RETURNS TABLE(id uuid, key text, label text, data_type text, unit text, options_list_id uuid, sort_order integer, form_col_span smallint, hidden boolean, options jsonb)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
BEGIN
  v_user := public.qe__check_token(_token);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Session expired. Please sign in again.';
  END IF;
  IF NOT public.can_edit_table(v_user, _table_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  RETURN QUERY
  SELECT c.id, c.key, c.label, c.data_type, c.unit, c.options_list_id,
         c.sort_order, c.form_col_span, c.hidden,
         COALESCE(
           (SELECT jsonb_agg(ov.value ORDER BY ov.sort_order)
              FROM public.option_values ov
             WHERE ov.list_id = c.options_list_id
               AND ov.is_active),
           '[]'::jsonb
         ) AS options
    FROM public.columns c
   WHERE c.table_id = _table_id
     AND c.hidden = false
     AND c.data_type NOT IN ('formula','color_alloc','pakkal_details','ord_items','disp_items','wp_deliveries','wp_deductions')
   ORDER BY c.sort_order, c.label;
END;
$$;

-- qe_insert_row keeps using qe__resolve_token (volatile, refreshes session expiry on every write)
