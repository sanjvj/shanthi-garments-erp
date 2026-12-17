
-- =========================================
-- ROLES
-- =========================================
CREATE TYPE public.app_role AS ENUM ('admin', 'staff');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- First signup becomes admin, every other signup becomes staff
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  user_count int;
BEGIN
  SELECT COUNT(*) INTO user_count FROM public.user_roles;
  IF user_count = 0 THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'admin');
  ELSE
    INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'staff');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_role();

CREATE POLICY "Users can read own role"
  ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage roles"
  ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- =========================================
-- META SCHEMA
-- =========================================
CREATE TABLE public.modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  icon text,
  color text,
  sort_order int NOT NULL DEFAULT 0,
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.module_tables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  row_limit int,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.module_tables(module_id);

CREATE TABLE public.option_lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.option_values (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id uuid NOT NULL REFERENCES public.option_lists(id) ON DELETE CASCADE,
  value text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.option_values(list_id);

CREATE TABLE public.columns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id uuid NOT NULL REFERENCES public.module_tables(id) ON DELETE CASCADE,
  key text NOT NULL,
  label text NOT NULL,
  data_type text NOT NULL DEFAULT 'text', -- text|number|date|select|checkbox|formula
  unit text,
  options_list_id uuid REFERENCES public.option_lists(id) ON DELETE SET NULL,
  formula text,
  sort_order int NOT NULL DEFAULT 0,
  width int,
  role_badge text, -- 'in' | 'out' | null
  hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (table_id, key)
);
CREATE INDEX ON public.columns(table_id);

CREATE TABLE public.kpis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  label text NOT NULL,
  formula text NOT NULL, -- e.g. SUM(in), COUNT(), AVG(weak_pct)
  unit text,
  color text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.kpis(module_id);

CREATE TABLE public.ui_text (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- =========================================
-- DATA
-- =========================================
CREATE TABLE public.data_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_id uuid NOT NULL REFERENCES public.module_tables(id) ON DELETE CASCADE,
  values jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX ON public.data_rows(table_id, sort_order);

-- =========================================
-- RLS
-- =========================================
ALTER TABLE public.modules        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_tables  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.columns        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpis           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.option_lists   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.option_values  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ui_text        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_rows      ENABLE ROW LEVEL SECURITY;

-- Read: any signed-in user
-- Write: schema tables = admin only
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT unnest(ARRAY['modules','module_tables','columns','kpis','option_lists','ui_text']) LOOP
    EXECUTE format('CREATE POLICY "read all" ON public.%I FOR SELECT TO authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY "admin write" ON public.%I FOR ALL TO authenticated USING (public.has_role(auth.uid(),''admin'')) WITH CHECK (public.has_role(auth.uid(),''admin''))', t);
  END LOOP;
END $$;

-- option_values: any authed user can manage
CREATE POLICY "read option_values"  ON public.option_values FOR SELECT TO authenticated USING (true);
CREATE POLICY "write option_values" ON public.option_values FOR ALL    TO authenticated USING (true) WITH CHECK (true);

-- data_rows: any authed user can read/write
CREATE POLICY "read data_rows"  ON public.data_rows FOR SELECT TO authenticated USING (true);
CREATE POLICY "write data_rows" ON public.data_rows FOR ALL    TO authenticated USING (true) WITH CHECK (true);

-- =========================================
-- SEED: Saree business modules from the mockup
-- =========================================
WITH m AS (
  INSERT INTO public.modules (slug, name, icon, color, sort_order) VALUES
    ('yarn', 'Raw Yarn',        '📦', '#0E9490', 1),
    ('dye',  'Dying',            '🎨', '#7C3AED', 2),
    ('size', 'Sizing',           '🧴', '#EF9F27', 3),
    ('pf',   'Production Flow',  '🧵', '#0E9490', 4),
    ('inv',  'Inventory',        '🗄️', '#0F6E56', 5),
    ('wp',   'Weaver Pay',       '💰', '#C05420', 6),
    ('pipe', 'Pipeline',         '🔄', '#0E9490', 7),
    ('dash', 'Dashboard',        '📊', '#1A3A4A', 8)
  RETURNING id, slug
),
t_yarn AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Raw Yarn Stock', 1 FROM m WHERE slug='yarn' RETURNING id
),
t_dye AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Dying Log', 1 FROM m WHERE slug='dye' RETURNING id
),
t_size AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Sizing Log', 1 FROM m WHERE slug='size' RETURNING id
),
t_pf AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Production Flow', 1 FROM m WHERE slug='pf' RETURNING id
),
t_inv AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Inventory', 1 FROM m WHERE slug='inv' RETURNING id
),
t_wp AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Weaver Pay', 1 FROM m WHERE slug='wp' RETURNING id
),
t_pipe AS (
  INSERT INTO public.module_tables (module_id, name, sort_order)
  SELECT id, 'Pipeline', 1 FROM m WHERE slug='pipe' RETURNING id
)
-- Columns for Raw Yarn
INSERT INTO public.columns (table_id, key, label, data_type, unit, sort_order, role_badge) VALUES
  ((SELECT id FROM t_yarn), 'sno',     'S.No',    'text',     NULL,      1, NULL),
  ((SELECT id FROM t_yarn), 'date',    'Date',    'date',     NULL,      2, NULL),
  ((SELECT id FROM t_yarn), 'bill_no', 'Bill No', 'text',     NULL,      3, NULL),
  ((SELECT id FROM t_yarn), 'in_qty',  'In',      'number',   'Bundles', 4, 'in'),
  ((SELECT id FROM t_yarn), 'out_qty', 'Out',     'number',   'Bundles', 5, 'out'),
  ((SELECT id FROM t_yarn), 'out_type','Out Type','select',   NULL,      6, NULL),
  ((SELECT id FROM t_yarn), 'balance', 'Balance', 'formula',  'Bundles', 7, NULL),

-- Columns for Dying
  ((SELECT id FROM t_dye), 'sno',       'S.No',         'text',   NULL,    1, NULL),
  ((SELECT id FROM t_dye), 'date',      'Date',         'date',   NULL,    2, NULL),
  ((SELECT id FROM t_dye), 'colour_qty','Colour & Qty', 'text',   'Ketta', 3, NULL),
  ((SELECT id FROM t_dye), 'source',    'Source',       'select', NULL,    4, NULL),
  ((SELECT id FROM t_dye), 'day1',      '1st Day',      'checkbox', NULL,  5, NULL),
  ((SELECT id FROM t_dye), 'day2',      '2nd Day',      'checkbox', NULL,  6, NULL),
  ((SELECT id FROM t_dye), 'day3',      '3rd Day',      'checkbox', NULL,  7, NULL),
  ((SELECT id FROM t_dye), 'finished',  'Finished Qty', 'number', 'Ketta', 8, NULL),
  ((SELECT id FROM t_dye), 'remarks',   'Remarks',      'text',   NULL,    9, NULL),

-- Columns for Sizing
  ((SELECT id FROM t_size), 'sno',     'S.No',       'text',     NULL,    1, NULL),
  ((SELECT id FROM t_size), 'date',    'Date',       'date',     NULL,    2, NULL),
  ((SELECT id FROM t_size), 'colour',  'Colour',     'text',     NULL,    3, NULL),
  ((SELECT id FROM t_size), 'qty',     'Qty',        'number',   'Pcs',   4, 'in'),
  ((SELECT id FROM t_size), 'source',  'Source',     'select',   NULL,    5, NULL),
  ((SELECT id FROM t_size), 'close_t', 'Close Time', 'number',   'Hrs',   6, NULL),
  ((SELECT id FROM t_size), 'finish_t','Finish Time','number',   'Hrs',   7, NULL),
  ((SELECT id FROM t_size), 'weak_pct','Weak %',     'number',   '%',     8, NULL),
  ((SELECT id FROM t_size), 'remarks', 'Remarks',    'text',     NULL,    9, NULL),

-- Columns for Production Flow
  ((SELECT id FROM t_pf), 'sno',       'S.No',     'text',   NULL,   1, NULL),
  ((SELECT id FROM t_pf), 'date',      'Date',     'date',   NULL,   2, NULL),
  ((SELECT id FROM t_pf), 'weaver',    'Weaver',   'text',   NULL,   3, NULL),
  ((SELECT id FROM t_pf), 'design',    'Design',   'text',   NULL,   4, NULL),
  ((SELECT id FROM t_pf), 'colour',    'Colour',   'text',   NULL,   5, NULL),
  ((SELECT id FROM t_pf), 'qty_given', 'Qty Given','number', 'Pcs',  6, 'out'),
  ((SELECT id FROM t_pf), 'qty_recv',  'Qty Recv', 'number', 'Pcs',  7, 'in'),
  ((SELECT id FROM t_pf), 'status',    'Status',   'select', NULL,   8, NULL),

-- Columns for Inventory
  ((SELECT id FROM t_inv), 'sno',     'S.No',    'text',   NULL,    1, NULL),
  ((SELECT id FROM t_inv), 'item',    'Item',    'text',   NULL,    2, NULL),
  ((SELECT id FROM t_inv), 'design',  'Design',  'text',   NULL,    3, NULL),
  ((SELECT id FROM t_inv), 'colour',  'Colour',  'text',   NULL,    4, NULL),
  ((SELECT id FROM t_inv), 'in_qty',  'In',      'number', 'Pcs',   5, 'in'),
  ((SELECT id FROM t_inv), 'out_qty', 'Out',     'number', 'Pcs',   6, 'out'),
  ((SELECT id FROM t_inv), 'balance', 'Balance', 'formula','Pcs',   7, NULL),

-- Columns for Weaver Pay
  ((SELECT id FROM t_wp), 'sno',      'S.No',      'text',    NULL,   1, NULL),
  ((SELECT id FROM t_wp), 'date',     'Date',      'date',    NULL,   2, NULL),
  ((SELECT id FROM t_wp), 'weaver',   'Weaver',    'text',    NULL,   3, NULL),
  ((SELECT id FROM t_wp), 'design',   'Design',    'text',    NULL,   4, NULL),
  ((SELECT id FROM t_wp), 'pcs',      'Pcs',       'number',  'Pcs',  5, NULL),
  ((SELECT id FROM t_wp), 'rate',     'Rate',      'number',  '₹',    6, NULL),
  ((SELECT id FROM t_wp), 'amount',   'Amount',    'formula', '₹',    7, NULL),
  ((SELECT id FROM t_wp), 'paid',     'Paid',      'number',  '₹',    8, NULL),
  ((SELECT id FROM t_wp), 'balance',  'Balance',   'formula', '₹',    9, NULL),

-- Columns for Pipeline
  ((SELECT id FROM t_pipe), 'sno',      'S.No',     'text',   NULL,   1, NULL),
  ((SELECT id FROM t_pipe), 'stage',    'Stage',    'select', NULL,   2, NULL),
  ((SELECT id FROM t_pipe), 'design',   'Design',   'text',   NULL,   3, NULL),
  ((SELECT id FROM t_pipe), 'colour',   'Colour',   'text',   NULL,   4, NULL),
  ((SELECT id FROM t_pipe), 'qty',      'Qty',      'number', 'Pcs',  5, NULL),
  ((SELECT id FROM t_pipe), 'eta',      'ETA',      'date',   NULL,   6, NULL),
  ((SELECT id FROM t_pipe), 'progress', 'Progress', 'number', '%',    7, NULL);

-- Option lists
WITH ol AS (
  INSERT INTO public.option_lists (name) VALUES
    ('Out Type'), ('Source'), ('Status'), ('Stage')
  RETURNING id, name
)
INSERT INTO public.option_values (list_id, value, sort_order)
SELECT id, v.value, v.so FROM ol JOIN (VALUES
  ('Out Type','In-House',1),
  ('Out Type','Out-Source',2),
  ('Source','In-House',1),
  ('Source','Out-Source',2),
  ('Status','Pending',1),
  ('Status','In Progress',2),
  ('Status','Done',3),
  ('Stage','Yarn',1),
  ('Stage','Dying',2),
  ('Stage','Sizing',3),
  ('Stage','Weaving',4),
  ('Stage','Finished',5)
) AS v(list_name, value, so) ON v.list_name = ol.name;

-- Wire option lists to select columns
UPDATE public.columns SET options_list_id = (SELECT id FROM public.option_lists WHERE name='Out Type')
  WHERE key='out_type';
UPDATE public.columns SET options_list_id = (SELECT id FROM public.option_lists WHERE name='Source')
  WHERE key='source';
UPDATE public.columns SET options_list_id = (SELECT id FROM public.option_lists WHERE name='Status')
  WHERE key='status';
UPDATE public.columns SET options_list_id = (SELECT id FROM public.option_lists WHERE name='Stage')
  WHERE key='stage';

-- Formulas
UPDATE public.columns SET formula = 'RUNNING_BALANCE(in_qty, out_qty)' WHERE key='balance' AND table_id IN (SELECT id FROM module_tables WHERE name IN ('Raw Yarn Stock','Inventory'));
UPDATE public.columns SET formula = 'pcs * rate' WHERE key='amount';
UPDATE public.columns SET formula = 'amount - paid' WHERE key='balance' AND table_id = (SELECT id FROM module_tables WHERE name='Weaver Pay');

-- KPIs
INSERT INTO public.kpis (module_id, label, formula, unit, color, sort_order)
SELECT id, k.label, k.formula, k.unit, k.color, k.so FROM modules JOIN (VALUES
  ('yarn','Overall Balance','RUNNING_BALANCE(in_qty,out_qty)','Bundles','#0E9490',1),
  ('yarn','Total In','SUM(in_qty)','Bundles','#0F6E56',2),
  ('yarn','Total Out','SUM(out_qty)','Bundles','#C05420',3),
  ('dye','Total Dyed','SUM(finished)','Ketta','#7C3AED',1),
  ('dye','Entries','COUNT()','Rows','#534AB7',2),
  ('size','Avg Close Time','AVG(close_t)','Hrs','#EF9F27',1),
  ('size','Avg Finish Time','AVG(finish_t)','Hrs','#BA7517',2),
  ('size','Avg Weak %','AVG(weak_pct)','%','#A32D2D',3),
  ('pf','Given','SUM(qty_given)','Pcs','#C05420',1),
  ('pf','Received','SUM(qty_recv)','Pcs','#0F6E56',2),
  ('inv','Total In','SUM(in_qty)','Pcs','#0F6E56',1),
  ('inv','Total Out','SUM(out_qty)','Pcs','#C05420',2),
  ('inv','Balance','RUNNING_BALANCE(in_qty,out_qty)','Pcs','#0E9490',3),
  ('wp','Total Amount','SUM(amount)','₹','#0E9490',1),
  ('wp','Total Paid','SUM(paid)','₹','#0F6E56',2),
  ('wp','Outstanding','SUM(balance)','₹','#A32D2D',3),
  ('pipe','Active','COUNT()','Rows','#0E9490',1),
  ('pipe','Avg Progress','AVG(progress)','%','#7C3AED',2)
) AS k(slug,label,formula,unit,color,so) ON k.slug = modules.slug;

-- UI text
INSERT INTO public.ui_text (key, value) VALUES
  ('app.title', '🏭 Shanthi Garments ERP'),
  ('app.subtitle', 'Sangai Cotton · Sivakasi'),
  ('biz.label', 'Saree');
