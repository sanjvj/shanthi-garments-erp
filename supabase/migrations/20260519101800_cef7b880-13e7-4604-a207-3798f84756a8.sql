
-- Shift existing Weaver Pay columns down to make room for "color" at position 8
UPDATE public.columns
SET sort_order = sort_order + 1
WHERE table_id = 'd109fd70-1b4d-482e-8618-353f5429aa9b'
  AND sort_order >= 8;

-- Insert Color column wired to the Colours option list
INSERT INTO public.columns (table_id, key, label, data_type, options_list_id, sort_order)
VALUES (
  'd109fd70-1b4d-482e-8618-353f5429aa9b',
  'color',
  'Color',
  'select',
  '3e9778f1-a658-49c4-930d-74024c1e7d53',
  8
);
