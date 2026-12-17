
DROP FUNCTION IF EXISTS public.public_track_dispatch(text);

CREATE OR REPLACE FUNCTION public.public_track_dispatch(_ref text)
RETURNS TABLE (
  dispatch_no text,
  dispatch_date text,
  order_no text,
  buyer_name text,
  city text,
  design text,
  color text,
  qty numeric,
  status text,
  transport text,
  lr_no text,
  remarks text
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (values->>'dispatch_no')::text AS dispatch_no,
    (values->>'date')::text        AS dispatch_date,
    (values->>'order_no')::text    AS order_no,
    (values->>'buyer_name')::text  AS buyer_name,
    (values->>'city')::text        AS city,
    (values->>'design')::text      AS design,
    (values->>'color')::text       AS color,
    NULLIF(values->>'qty','')::numeric AS qty,
    (values->>'status')::text      AS status,
    (values->>'transport')::text   AS transport,
    (values->>'lr_no')::text       AS lr_no,
    (values->>'remarks')::text     AS remarks
  FROM public.data_rows
  WHERE table_id = 'd0d0d0d0-0000-4000-8000-000000000002'
    AND (
      values->>'dispatch_no' = _ref
      OR values->>'order_no' = _ref
    )
  ORDER BY (values->>'date') DESC NULLS LAST, created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.public_track_dispatch(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_track_dispatch(text) TO anon, authenticated;
