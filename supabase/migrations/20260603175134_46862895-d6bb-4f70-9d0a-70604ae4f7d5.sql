
-- 1. Cost Sheet module
INSERT INTO public.modules (slug, name, icon, color, sort_order, hidden)
VALUES ('cost', 'Cost Sheet', '🧮', '#3b6fa0',
  COALESCE((SELECT MAX(sort_order) + 1 FROM public.modules), 0), false)
ON CONFLICT DO NOTHING;

-- 2. cost_sheets table
CREATE TABLE public.cost_sheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  design text NOT NULL UNIQUE,
  raw_yarn_rate_per_kettu numeric NOT NULL DEFAULT 0,
  dye_rate_override numeric,
  size_rate_override numeric,
  weaver_charge_override numeric,
  pakkal_charge_override numeric,
  folding_enabled boolean NOT NULL DEFAULT true,
  folding_rate_per_pc numeric NOT NULL DEFAULT 5,
  transport numeric NOT NULL DEFAULT 0,
  extra_charges numeric NOT NULL DEFAULT 0,
  margin_targets jsonb NOT NULL DEFAULT '[15,20,25,30]'::jsonb,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cost_sheets TO authenticated;
GRANT ALL ON public.cost_sheets TO service_role;

ALTER TABLE public.cost_sheets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read cost_sheets" ON public.cost_sheets
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "write cost_sheets" ON public.cost_sheets
  FOR ALL TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE TRIGGER update_cost_sheets_updated_at
  BEFORE UPDATE ON public.cost_sheets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
