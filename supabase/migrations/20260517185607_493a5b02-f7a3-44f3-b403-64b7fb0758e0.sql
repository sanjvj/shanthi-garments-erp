
-- Replace permissive policies with auth.uid() IS NOT NULL
DROP POLICY IF EXISTS "write data_rows"     ON public.data_rows;
DROP POLICY IF EXISTS "write option_values" ON public.option_values;

CREATE POLICY "write data_rows" ON public.data_rows
  FOR ALL TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "write option_values" ON public.option_values
  FOR ALL TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

-- Lock down SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT  EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user_role() FROM public, anon, authenticated;
