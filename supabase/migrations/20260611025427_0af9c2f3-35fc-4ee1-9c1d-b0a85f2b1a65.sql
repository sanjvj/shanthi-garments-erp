CREATE OR REPLACE FUNCTION public.qe_list_columns(_token uuid, _table_id uuid)
RETURNS TABLE(
  id uuid,
  key text,
  label text,
  data_type text,
  unit text,
  options_list_id uuid,
  sort_order int,
  form_col_span smallint,
  hidden boolean,
  options jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
BEGIN
  v_user := public.qe__resolve_token(_token);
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