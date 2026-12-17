
-- 1. PIN columns on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS entry_pin_hash text,
  ADD COLUMN IF NOT EXISTS entry_pin_set_at timestamptz;

-- 2. Sessions table
CREATE TABLE IF NOT EXISTS public.quick_entry_sessions (
  token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '15 minutes')
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quick_entry_sessions TO authenticated;
GRANT ALL ON public.quick_entry_sessions TO service_role;
ALTER TABLE public.quick_entry_sessions ENABLE ROW LEVEL SECURITY;
-- no policies: only definer functions access this table

-- 3. Attempts table
CREATE TABLE IF NOT EXISTS public.quick_entry_attempts (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  success boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS quick_entry_attempts_user_time_idx
  ON public.quick_entry_attempts(user_id, attempted_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quick_entry_attempts TO authenticated;
GRANT ALL ON public.quick_entry_attempts TO service_role;
ALTER TABLE public.quick_entry_attempts ENABLE ROW LEVEL SECURITY;
-- no policies: only definer functions access this table

-- pgcrypto for crypt()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 4. Admin sets a user's PIN (called by an authenticated admin)
CREATE OR REPLACE FUNCTION public.qe_admin_set_pin(_user_id uuid, _pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can set PINs';
  END IF;
  IF _pin IS NULL OR _pin !~ '^[0-9]{4}$' THEN
    RAISE EXCEPTION 'PIN must be exactly 4 digits';
  END IF;
  UPDATE public.profiles
     SET entry_pin_hash = crypt(_pin, gen_salt('bf', 8)),
         entry_pin_set_at = now()
   WHERE user_id = _user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found for user';
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.qe_admin_set_pin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qe_admin_set_pin(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.qe_admin_clear_pin(_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins can clear PINs';
  END IF;
  UPDATE public.profiles
     SET entry_pin_hash = NULL,
         entry_pin_set_at = NULL
   WHERE user_id = _user_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.qe_admin_clear_pin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qe_admin_clear_pin(uuid) TO authenticated;

-- 5. Admin-only listing of which users have a PIN (for the admin page badge)
CREATE OR REPLACE FUNCTION public.qe_admin_list_pin_status()
RETURNS TABLE(user_id uuid, has_pin boolean, set_at timestamptz)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admins';
  END IF;
  RETURN QUERY
  SELECT p.user_id, (p.entry_pin_hash IS NOT NULL), p.entry_pin_set_at
    FROM public.profiles p;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.qe_admin_list_pin_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qe_admin_list_pin_status() TO authenticated;

-- 6. PUBLIC: list operators (only those with PIN set)
CREATE OR REPLACE FUNCTION public.qe_list_operators()
RETURNS TABLE(user_id uuid, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.user_id,
         COALESCE(NULLIF(TRIM(COALESCE(p.first_name,'') || ' ' || COALESCE(p.last_name,'')), ''), p.email, 'User') AS name
    FROM public.profiles p
   WHERE p.entry_pin_hash IS NOT NULL
   ORDER BY name;
$$;
GRANT EXECUTE ON FUNCTION public.qe_list_operators() TO anon, authenticated;

-- 7. PUBLIC: sign in with PIN; returns token
CREATE OR REPLACE FUNCTION public.qe_login(_user_id uuid, _pin text)
RETURNS TABLE(token uuid, expires_at timestamptz, operator_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_hash text;
  v_fail_count int;
  v_token uuid;
  v_expires timestamptz;
  v_name text;
BEGIN
  -- lockout: 5+ failures in last 15 min
  SELECT COUNT(*) INTO v_fail_count
    FROM public.quick_entry_attempts
   WHERE user_id = _user_id
     AND success = false
     AND attempted_at > now() - interval '15 minutes';
  IF v_fail_count >= 5 THEN
    RAISE EXCEPTION 'Too many failed attempts. Try again later.';
  END IF;

  SELECT entry_pin_hash,
         COALESCE(NULLIF(TRIM(COALESCE(first_name,'') || ' ' || COALESCE(last_name,'')), ''), email, 'User')
    INTO v_hash, v_name
    FROM public.profiles
   WHERE user_id = _user_id;

  IF v_hash IS NULL OR _pin IS NULL OR v_hash <> crypt(_pin, v_hash) THEN
    INSERT INTO public.quick_entry_attempts(user_id, success) VALUES (_user_id, false);
    RAISE EXCEPTION 'Invalid PIN';
  END IF;

  INSERT INTO public.quick_entry_attempts(user_id, success) VALUES (_user_id, true);

  v_token := gen_random_uuid();
  v_expires := now() + interval '15 minutes';
  INSERT INTO public.quick_entry_sessions(token, user_id, expires_at)
       VALUES (v_token, _user_id, v_expires);

  -- cleanup old sessions
  DELETE FROM public.quick_entry_sessions WHERE expires_at < now() - interval '1 day';

  RETURN QUERY SELECT v_token, v_expires, v_name;
END;
$$;
GRANT EXECUTE ON FUNCTION public.qe_login(uuid, text) TO anon, authenticated;

-- helper: validate token and return user_id (extends session by another 15 min on use)
CREATE OR REPLACE FUNCTION public.qe__resolve_token(_token uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
BEGIN
  SELECT user_id INTO v_user
    FROM public.quick_entry_sessions
   WHERE token = _token AND expires_at > now();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Session expired. Please sign in again.';
  END IF;
  UPDATE public.quick_entry_sessions
     SET expires_at = now() + interval '15 minutes'
   WHERE token = _token;
  RETURN v_user;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.qe__resolve_token(uuid) FROM PUBLIC, anon, authenticated;

-- 8. PUBLIC: list modules + tables the operator can edit
CREATE OR REPLACE FUNCTION public.qe_list_modules(_token uuid)
RETURNS TABLE(
  module_id uuid,
  module_name text,
  module_slug text,
  module_icon text,
  module_color text,
  table_id uuid,
  table_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
BEGIN
  v_user := public.qe__resolve_token(_token);
  RETURN QUERY
  SELECT m.id, m.name, m.slug, m.icon, m.color, mt.id, mt.name
    FROM public.modules m
    JOIN public.module_tables mt ON mt.module_id = m.id
   WHERE m.hidden = false
     AND public.get_module_permission(v_user, m.id) = 'edit'
   ORDER BY m.sort_order, m.name, mt.sort_order, mt.name;
END;
$$;
GRANT EXECUTE ON FUNCTION public.qe_list_modules(uuid) TO anon, authenticated;

-- 9. PUBLIC: list columns for a chosen table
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
STABLE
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
GRANT EXECUTE ON FUNCTION public.qe_list_columns(uuid, uuid) TO anon, authenticated;

-- 10. PUBLIC: insert a row
CREATE OR REPLACE FUNCTION public.qe_insert_row(_token uuid, _table_id uuid, _values jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_max_sort int;
  v_id uuid;
BEGIN
  v_user := public.qe__resolve_token(_token);
  IF NOT public.can_edit_table(v_user, _table_id) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;
  IF _values IS NULL OR jsonb_typeof(_values) <> 'object' THEN
    RAISE EXCEPTION 'Values must be a JSON object';
  END IF;

  SELECT COALESCE(MAX(sort_order),0) + 1 INTO v_max_sort
    FROM public.data_rows WHERE table_id = _table_id;

  INSERT INTO public.data_rows(table_id, values, sort_order, created_by)
       VALUES (_table_id, _values, v_max_sort, v_user)
    RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.qe_insert_row(uuid, uuid, jsonb) TO anon, authenticated;

-- 11. PUBLIC: sign out
CREATE OR REPLACE FUNCTION public.qe_logout(_token uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.quick_entry_sessions WHERE token = _token;
$$;
GRANT EXECUTE ON FUNCTION public.qe_logout(uuid) TO anon, authenticated;
