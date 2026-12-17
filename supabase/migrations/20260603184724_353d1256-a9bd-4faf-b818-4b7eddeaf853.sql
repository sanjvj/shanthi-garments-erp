ALTER TABLE public.cost_sheets
  ADD COLUMN IF NOT EXISTS selected_batch_key text,
  ADD COLUMN IF NOT EXISTS raw_yarn_rate_override numeric;