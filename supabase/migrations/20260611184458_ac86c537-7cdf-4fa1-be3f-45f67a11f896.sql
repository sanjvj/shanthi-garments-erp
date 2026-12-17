CREATE OR REPLACE FUNCTION public.qe_get_form_context(_token uuid, _table_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user uuid;
  v_module_slug text;
  v_table_name text;
  v_columns jsonb;
  v_options jsonb;
  v_list_ids uuid[];
  v_pf jsonb := '[]'::jsonb;
  v_wp jsonb := '[]'::jsonb;
  v_inv jsonb := '[]'::jsonb;
  v_pakkal jsonb := '[]'::jsonb;
  v_ord jsonb := '[]'::jsonb;
  v_extra_bills jsonb := '[]'::jsonb;

  PF_ID    constant uuid := '1bbef867-774b-484f-a3c9-5cea0d9de24d';
  WP_ID    constant uuid := 'd109fd70-1b4d-482e-8618-353f5429aa9b';
  INV_ID   constant uuid := 'b6263878-99bf-4c12-9a3c-428481717a9e';
  PAKKAL_ID constant uuid := 'a3333333-0000-4000-8000-000000000010';
  ORD_ID   constant uuid := 'c1d2e3f4-0002-4000-8000-000000000002';
  SIZE_ID  constant uuid := '4d720b99-c38d-4d65-89d3-321d85627274';
  DYE_ID   constant uuid := '73b04753-5f7b-4df1-be0b-5d6989734f4e';
BEGIN
  v_user := public.qe__check_token(_token);
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Session expired. Please sign in again.';
  END IF;
  IF NOT public.can_edit_table(v_user, _table_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  SELECT m.slug, mt.name
    INTO v_module_slug, v_table_name
    FROM public.module_tables mt
    JOIN public.modules m ON m.id = mt.module_id
   WHERE mt.id = _table_id;

  SELECT COALESCE(jsonb_agg(
           jsonb_build_object(
             'id', c.id,
             'key', c.key,
             'label', c.label,
             'data_type', c.data_type,
             'unit', c.unit,
             'formula', c.formula,
             'options_list_id', c.options_list_id,
             'role_badge', c.role_badge,
             'hidden', c.hidden,
             'form_col_span', c.form_col_span,
             'sort_order', c.sort_order
           )
           ORDER BY c.sort_order, c.label
         ), '[]'::jsonb)
    INTO v_columns
    FROM public.columns c
   WHERE c.table_id = _table_id;

  SELECT COALESCE(array_agg(DISTINCT c.options_list_id) FILTER (WHERE c.options_list_id IS NOT NULL), '{}')
    INTO v_list_ids
    FROM public.columns c
   WHERE c.table_id = _table_id;

  SELECT COALESCE(jsonb_object_agg(list_id, vals), '{}'::jsonb)
    INTO v_options
    FROM (
      SELECT ov.list_id,
             jsonb_agg(ov.value ORDER BY ov.sort_order) AS vals
        FROM public.option_values ov
       WHERE ov.list_id = ANY(v_list_ids)
         AND ov.is_active
       GROUP BY ov.list_id
    ) s;

  IF v_module_slug IN ('wp','pakkal','pf') THEN
    SELECT COALESCE(jsonb_agg(dr.values ORDER BY dr.sort_order, dr.created_at), '[]'::jsonb)
      INTO v_pf
      FROM public.data_rows dr
     WHERE dr.table_id = PF_ID;
  END IF;

  IF v_module_slug = 'wp' THEN
    SELECT COALESCE(jsonb_agg(dr.values || jsonb_build_object('id', dr.id::text)
                              ORDER BY dr.sort_order, dr.created_at), '[]'::jsonb)
      INTO v_wp
      FROM public.data_rows dr
     WHERE dr.table_id = WP_ID;
  END IF;

  IF v_module_slug IN ('ord','disp') THEN
    SELECT COALESCE(jsonb_agg(dr.values ORDER BY dr.sort_order, dr.created_at), '[]'::jsonb)
      INTO v_inv
      FROM public.data_rows dr
     WHERE dr.table_id = INV_ID;
  END IF;

  IF v_module_slug IN ('pakkal','pf') THEN
    SELECT COALESCE(jsonb_agg(dr.values ORDER BY dr.sort_order, dr.created_at), '[]'::jsonb)
      INTO v_pakkal
      FROM public.data_rows dr
     WHERE dr.table_id = PAKKAL_ID;
  END IF;

  IF v_module_slug = 'disp' THEN
    SELECT COALESCE(jsonb_agg(dr.values || jsonb_build_object('id', dr.id::text)
                              ORDER BY dr.sort_order, dr.created_at), '[]'::jsonb)
      INTO v_ord
      FROM public.data_rows dr
     WHERE dr.table_id = ORD_ID;
  END IF;

  IF v_module_slug = 'pakkal' THEN
    SELECT COALESCE(jsonb_agg(DISTINCT v), '[]'::jsonb)
      INTO v_extra_bills
      FROM (
        SELECT NULLIF(TRIM(dr.values->>'yellow_list'), '') AS v
          FROM public.data_rows dr
         WHERE dr.table_id IN (SIZE_ID, DYE_ID)
      ) s
     WHERE v IS NOT NULL;
  END IF;

  RETURN jsonb_build_object(
    'module_slug', v_module_slug,
    'table_name', v_table_name,
    'columns', v_columns,
    'options_by_list', v_options,
    'pf_rows', v_pf,
    'wp_rows', v_wp,
    'inv_rows', v_inv,
    'pakkal_rows', v_pakkal,
    'ord_rows', v_ord,
    'extra_bill_options', v_extra_bills
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.qe_get_form_context(uuid, uuid) TO anon, authenticated;