CREATE TABLE public.dyeing_units (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.dyeing_units TO authenticated;
GRANT ALL ON public.dyeing_units TO service_role;

ALTER TABLE public.dyeing_units ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read dyeing_units"
  ON public.dyeing_units FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "write dyeing_units"
  ON public.dyeing_units FOR ALL
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_dyeing_units_updated_at
  BEFORE UPDATE ON public.dyeing_units
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Seed from existing distinct outsource_name values in data_rows
INSERT INTO public.dyeing_units (name)
SELECT DISTINCT trim(values->>'outsource_name') AS name
FROM public.data_rows
WHERE values->>'outsource_name' IS NOT NULL
  AND trim(values->>'outsource_name') <> ''
ON CONFLICT (name) DO NOTHING;