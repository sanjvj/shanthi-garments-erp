CREATE OR REPLACE FUNCTION public.qe_login(_user_id uuid, _pin text)
RETURNS TABLE(token uuid, expires_at timestamptz, operator_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash text;
  v_fail_count int;
  v_token uuid;
  v_expires timestamptz;
  v_name text;
BEGIN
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

  IF v_hash IS NULL OR _pin IS NULL OR v_hash <> extensions.crypt(_pin, v_hash) THEN
    INSERT INTO public.quick_entry_attempts(user_id, success) VALUES (_user_id, false);
    RAISE EXCEPTION 'Invalid PIN';
  END IF;

  INSERT INTO public.quick_entry_attempts(user_id, success) VALUES (_user_id, true);

  v_token := gen_random_uuid();
  v_expires := now() + interval '15 minutes';
  INSERT INTO public.quick_entry_sessions(token, user_id, expires_at)
       VALUES (v_token, _user_id, v_expires);

  DELETE FROM public.quick_entry_sessions s WHERE s.expires_at < now() - interval '1 day';

  RETURN QUERY SELECT v_token, v_expires, v_name;
END;
$$;