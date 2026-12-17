ALTER TABLE public.option_values ADD COLUMN is_active boolean NOT NULL DEFAULT true;
CREATE INDEX option_values_list_active_idx ON public.option_values (list_id, is_active);