ALTER TABLE public.cost_sheets
  ADD COLUMN IF NOT EXISTS boiling_material_rate_per_kettu numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dye_material_rate_per_kettu numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS size_material_rate_per_kettu numeric NOT NULL DEFAULT 0;