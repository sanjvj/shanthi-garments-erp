-- 1. Tighten profiles SELECT policy: only owner or admin
DROP POLICY IF EXISTS "Authenticated users can read profiles" ON public.profiles;

CREATE POLICY "Users can read own profile or admins read all"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

-- 2. Restrict dyeing_units writes to admins only; keep reads open to authenticated
DROP POLICY IF EXISTS "write dyeing_units" ON public.dyeing_units;

CREATE POLICY "Admins manage dyeing_units"
ON public.dyeing_units
FOR ALL
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));