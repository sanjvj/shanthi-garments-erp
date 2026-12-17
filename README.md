# Shanthi Garments ERP

A schema-driven textile and saree manufacturing ERP built with **React 19**, **TypeScript**, **TanStack Start / Router / Query**, **Tailwind CSS v4**, and **Supabase (PostgreSQL + RLS + PL/pgSQL RPCs)**, deployable to **Cloudflare Workers**.

It digitizes end-to-end factory operations—from raw yarn intake, dyeing, sizing, and warping (*Pakkal*) to weaver production runs, piece-rate payroll slips, finished inventory, customer orders, dispatch tracking, and unit cost sheets.

---

## Key Features

- **12 Configurable Modules (9 Operational/Ledger Stages + 3 Analytics/Costing Views):**
  - `yarn` — Raw Yarn Stock & mill issue tracking
  - `dye` — In-house & outsourced Boiling / Dyeing logs with 3-day status tracking
  - `size` — Sizing logs with close/finish timing and weak % KPIs
  - `pakkal` — Warping yarn allocations, per-page meter calculation, and running `(weaver, design)` hold-balance tracking
  - `pf` — Production Flow with per-colour allocation and `pakkal_details` yarn specs
  - `wp` — Weaver Pay piece-rate payroll grouping by `(bill_no, pt_no)` with A4 PDF wage slip generation (`jsPDF`) and WhatsApp summary export
  - `inv` — Saree & yarn Inventory dashboard with automatic Stock-In / Stock-Out updates from Weaver Pay, Orders, and Dispatch
  - `ord` — Wholesale Orders with auto-numbered `SG-NN` references and multi-item line editing
  - `disp` — Dispatch tracking (`SG-NNN`) syncing order status (`Dispatched` / `Delivered`) and inventory deductions
  - `cost` — Design Cost Sheet with per-stage rate overrides and margin target tables
  - `pipe` — Stage-by-stage Production Pipeline dashboard
  - `dash` — Owner Analytics Dashboard (`Recharts` + `Framer Motion`)
- **Runtime Schema Editor (`/app/admin/schema`):** Admins can add/reorder columns (`text`, `number`, `date`, `select`, `checkbox`, `formula`), KPIs, widgets, and dropdown option lists dynamically without writing SQL migrations for standard fields.
- **Safe Formula & KPI Engine (`src/lib/formula.ts`):** Custom recursive-descent arithmetic evaluator (`+`, `-`, `*`, `/`, parentheses) plus domain functions (`RUNNING_BALANCE`, `HOURS_BETWEEN`, `PCT_EQ`, `STATUS_FROM_DATES`, `ITEMS_SUM`, `COUNT_FILLED`, `COUNT_DISTINCT`, `AVG_DAYS_BETWEEN`, `SUM`, `AVG`, `MIN`, `MAX`) without using `eval()`.
- **Shop-Floor PIN Kiosk (`/quick-entry`):** Tablet-friendly operator portal secured by 4-digit bcrypt-hashed PINs, 5-attempt lockout, sliding 15-minute session tokens, and PL/pgSQL `SECURITY DEFINER` RPCs (`qe_login`, `qe_get_form_context`, `qe_insert_row`).
- **Public Order Tracking (`/track`):** Unauthenticated dispatch lookup backed by `public_track_dispatch` RPC exposing only public-safe delivery fields.
- **Role & Module Access Control:** Admin/Staff roles (`user_roles`), per-module `view`/`edit` permissions (`user_module_permissions`), and PostgreSQL Row-Level Security (`can_edit_table`).

---

## Architecture

```mermaid
flowchart TB
  subgraph Client["Browser Client (React 19 + TanStack Router / Query + jsPDF)"]
    App["/app/m/$slug\nDynamic Tables, Joins, Formulas, PDFs"]
    Kiosk["/quick-entry\n4-Digit PIN Kiosk"]
    Track["/track\nPublic Order Lookup"]
    Login["/login\nEmail/Password Auth"]
  end

  subgraph Worker["Cloudflare Workers / Vite SSR"]
    Server["src/server.ts\nH3 Error Interceptor"]
    Start["src/start.ts\nJWT Attacher Middleware"]
    Fns["createServerFn RPCs\ngetLoginStats, saveColumnLayout"]
  end

  subgraph Supabase["Supabase Cloud (PostgREST + Auth + PostgreSQL)"]
    Auth["Supabase Auth (JWT)"]
    RPCs["PL/pgSQL RPCs\nqe_*, public_track_dispatch"]
    DB[("PostgreSQL\nmodules, columns, data_rows (JSONB),\ncost_sheets, dyeing_units, user_roles")]
  end

  App -->|PostgREST + JWT / RLS| Auth
  App -->|PostgREST + JWT / RLS| DB
  Kiosk -->|Anon Key + PIN Token| RPCs
  Track -->|Anon Key| RPCs
  Login -->|serverFn| Start
  Start --> Fns
  Fns -->|Service Role Key| DB
  RPCs --> DB
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, TanStack Router, TanStack Query v5, Tailwind CSS v4, Radix UI, Recharts, Framer Motion, `@dnd-kit` |
| **SSR & Edge** | TanStack Start, Vite 7, Nitro/H3 (`src/server.ts`), `@cloudflare/vite-plugin` (`wrangler.jsonc`) |
| **Backend & DB** | Supabase (PostgreSQL, Auth, PostgREST, RLS, PL/pgSQL RPCs, `pgcrypto`) |
| **Documents** | `jsPDF`, `jspdf-autotable`, `docx` |
| **Validation & Tooling** | Zod, React Hook Form, ESLint, Prettier, Bun |

---

## Project Structure

```text
src/
├── routes/
│   ├── app.m.$slug.tsx          # Dynamic module table, joins, mutations, PDF triggers
│   ├── app.admin.schema.tsx     # Admin schema, column, KPI, widget & option editor
│   ├── app.admin.users.tsx      # User roles, module permissions & PIN management
│   ├── app.admin.master-data.tsx# Master option list editor
│   ├── app.settings.fields.tsx  # Drag-and-drop form layout editor
│   ├── quick-entry.tsx          # Shop-floor 4-digit PIN kiosk
│   ├── track.tsx                # Public dispatch tracker
│   └── login.tsx                # Staff/admin sign-in & live activity stats
├── components/                  # Domain views (dying, sizing, pakkal, wp, ord, disp, cost, pipe, dash)
├── lib/
│   ├── formula.ts               # Recursive-descent expression & KPI evaluator
│   ├── pakkal-calc.ts           # Warping meter & hold-balance derivation
│   ├── weaver-pay-jobs.ts       # Piece-rate job grouping & due calculations
│   ├── weaver-pay-pdf.ts        # A4 Weaver Pay PDF generator
│   ├── table-pdf.ts             # Landscape table PDF exporter
│   ├── stats.functions.ts       # Public login counter serverFn
│   ├── columns.functions.ts     # Admin column layout serverFn
│   └── use-permissions.ts       # Client module permission hook
├── integrations/supabase/       # Browser client, server admin client, auth middleware, DB types
├── start.ts                     # Global request & serverFn middleware
└── server.ts                    # SSR entrypoint with H3 error recovery
supabase/
├── config.toml                  # Supabase CLI configuration
└── migrations/                  # Incremental PostgreSQL schema, RLS & RPC migrations
scripts/
└── build-sop.ts                 # Generates public/AJ-ERP-SOP.docx and public/AJ-ERP-SOP.pdf
```

---

## Getting Started

### 1. Prerequisites

- [Bun](https://bun.sh/) (or Node.js 20+)
- A [Supabase](https://supabase.com/) project with the migrations in `supabase/migrations/` applied

### 2. Environment Variables

Copy `.env.example` to `.env` and fill in your Supabase credentials (never commit `.env`):

```bash
cp .env.example .env
```

```env
SUPABASE_PROJECT_ID=your-project-id
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-anon-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

VITE_SUPABASE_PROJECT_ID=your-project-id
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-publishable-key
```

> **Security note:** `SUPABASE_SERVICE_ROLE_KEY` is used only on the server (`src/integrations/supabase/client.server.ts`) and must **never** be prefixed with `VITE_`.

### 3. Install & Run Locally

```bash
bun install
bun run dev
```

### 4. Available Scripts

| Script | Description |
| --- | --- |
| `bun run dev` | Start Vite development server |
| `bun run build` | Build client and Cloudflare SSR bundle |
| `bun run preview` | Preview production build |
| `bun run lint` | Run ESLint |
| `bun run format` | Format codebase with Prettier |
