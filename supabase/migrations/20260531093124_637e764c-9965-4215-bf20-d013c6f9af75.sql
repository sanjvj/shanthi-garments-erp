ALTER TABLE public.columns
  ADD COLUMN IF NOT EXISTS form_col_span smallint NOT NULL DEFAULT 1
    CHECK (form_col_span BETWEEN 1 AND 3);

-- Seed full-width defaults for wide editors so the form looks the same on first load
UPDATE public.columns
  SET form_col_span = 3
  WHERE data_type IN ('pakkal_details', 'color_alloc')
     OR key IN ('remarks');
