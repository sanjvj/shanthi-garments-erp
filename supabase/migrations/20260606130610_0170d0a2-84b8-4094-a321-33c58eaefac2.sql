
-- Per-user module permissions
CREATE TABLE public.user_module_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  permission text NOT NULL CHECK (permission IN ('view','edit')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, module_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_module_permissions TO authenticated;
GRANT ALL ON public.user_module_permissions TO service_role;

ALTER TABLE public.user_module_permissions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage permissions"
  ON public.user_module_permissions FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can read own permissions"
  ON public.user_module_permissions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TRIGGER ump_updated_at
  BEFORE UPDATE ON public.user_module_permissions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper: get a user's permission on a module (admins always 'edit')
CREATE OR REPLACE FUNCTION public.get_module_permission(_user_id uuid, _module_id uuid)
RETURNS text
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN public.has_role(_user_id, 'admin') THEN 'edit'
    ELSE (SELECT permission FROM public.user_module_permissions WHERE user_id = _user_id AND module_id = _module_id)
  END;
$$;

-- Helper: can the user edit data inside a given data table (resolves table -> module)
CREATE OR REPLACE FUNCTION public.can_edit_table(_user_id uuid, _table_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.has_role(_user_id, 'admin') OR EXISTS (
    SELECT 1
    FROM public.module_tables mt
    JOIN public.user_module_permissions ump
      ON ump.module_id = mt.module_id
    WHERE mt.id = _table_id
      AND ump.user_id = _user_id
      AND ump.permission = 'edit'
  );
$$;

-- Tighten data_rows write policy: replace the broad "write" policy with edit-gated ones
DROP POLICY IF EXISTS "write data_rows" ON public.data_rows;

CREATE POLICY "insert data_rows with edit"
  ON public.data_rows FOR INSERT
  TO authenticated
  WITH CHECK (public.can_edit_table(auth.uid(), table_id));

CREATE POLICY "update data_rows with edit"
  ON public.data_rows FOR UPDATE
  TO authenticated
  USING (public.can_edit_table(auth.uid(), table_id))
  WITH CHECK (public.can_edit_table(auth.uid(), table_id));

CREATE POLICY "delete data_rows with edit"
  ON public.data_rows FOR DELETE
  TO authenticated
  USING (public.can_edit_table(auth.uid(), table_id));
