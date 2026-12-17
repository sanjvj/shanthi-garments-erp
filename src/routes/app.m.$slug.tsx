import { createFileRoute, useSearch, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { MoreHorizontal, Pencil, Trash2, ChevronDown, ChevronUp, FileDown, Send, Columns3, ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { evalKpiFormula, evalRowFormula, formatValue, type Row } from "@/lib/formula";
import { WidgetGrid } from "@/components/widgets/WidgetGrid";
import { DyingKpiBoard } from "@/components/dying/DyingKpiBoard";
import { SizingKpiBoard } from "@/components/sizing/SizingKpiBoard";
import { SizingOutsourceSummary } from "@/components/sizing/SizingOutsourceSummary";
import { DyingOutsourceSummary } from "@/components/dying/DyingOutsourceSummary";
import { SizingColorsCard } from "@/components/sizing/SizingColorsCard";

import { RowFormDialog } from "@/components/row-form-dialog";
import { ProductionFlowBatchDialog } from "@/components/production/ProductionFlowBatchDialog";
import { PakkalSupplierBatchDialog } from "@/components/pakkal/PakkalSupplierBatchDialog";
import { WeaverPayBatchDialog } from "@/components/wp/WeaverPayBatchDialog";
import { InHouseDyingBulkDialog } from "@/components/dying/InHouseDyingBulkDialog";
import { InHouseDailyLedger } from "@/components/dying/InHouseDailyLedger";
import { OutsourceBulkDialog } from "@/components/dying/OutsourceBulkDialog";
import { SizingEntryDialog } from "@/components/sizing/SizingEntryDialog";
import { InHouseSizingBulkDialog } from "@/components/sizing/InHouseSizingBulkDialog";
import { OutsourceSizingBulkDialog } from "@/components/sizing/OutsourceSizingBulkDialog";
import { InventoryDashboard } from "@/components/inventory/InventoryDashboard";
import { WeaverPaySummary } from "@/components/wp/WeaverPaySummary";
import { PipelineDashboard } from "@/components/pipeline/PipelineDashboard";
import { OwnerDashboard } from "@/components/dashboard/OwnerDashboard";
import { CostSheetView } from "@/components/cost/CostSheetView";
import { ModuleHeaderStats } from "@/components/module-header-stats";
import { YarnKpiCards } from "@/components/yarn-kpi-cards";
import { ExportShareDialog } from "@/components/wp/ExportShareDialog";
import { IssueRowDialog } from "@/components/yarn/IssueRowDialog";
import { AvailableStockPanel } from "@/components/dying/AvailableStockPanel";

import { DyingStatusView } from "@/components/dying/DyingStatusView";
import { buildJobsFromRows, jobKey, jobSummaryText, type Job } from "@/lib/weaver-pay-jobs";
import { downloadJobPdf } from "@/lib/weaver-pay-pdf";
import { downloadTablePdf } from "@/lib/table-pdf";
import { derivePakkal, applyDerivedToValues } from "@/lib/pakkal-calc";
import { useConfirm } from "@/components/confirm-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { toast } from "sonner";
import { useMyPermissions } from "@/lib/use-permissions";

export const Route = createFileRoute("/app/m/$slug")({
  component: ModulePage,
});

type Column = {
  id: string;
  key: string;
  label: string;
  data_type: string;
  unit: string | null;
  formula: string | null;
  options_list_id: string | null;
  sort_order: number;
  role_badge: string | null;
  hidden: boolean;
};

type Kpi = { id: string; label: string; formula: string; unit: string | null; color: string | null; sort_order: number };
type Module = { id: string; slug: string; name: string; icon: string | null; color: string | null };
type TableDef = { id: string; name: string; sort_order: number };
type DataRow = { id: string; values: Row; sort_order: number };

function ModulePage() {
  const { slug } = Route.useParams();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [yarnStart, setYarnStart] = useState("");
  const [yarnEnd, setYarnEnd] = useState("");
  const [yarnSearch, setYarnSearch] = useState("");



  const { data: module } = useQuery({
    queryKey: ["module", slug],
    queryFn: async () => {
      const { data, error } = await supabase.from("modules").select("*").eq("slug", slug).maybeSingle();
      if (error) throw error;
      return data as Module | null;
    },
  });

  const { data: tables = [] } = useQuery({
    queryKey: ["module_tables", module?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("module_tables").select("*").eq("module_id", module!.id).order("sort_order");
      if (error) throw error;
      return data as TableDef[];
    },
    enabled: !!module?.id,
  });

  const { data: kpis = [] } = useQuery({
    queryKey: ["kpis", module?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kpis").select("*").eq("module_id", module!.id).order("sort_order");
      if (error) throw error;
      return data as Kpi[];
    },
    enabled: !!module?.id,
  });

  const perms = useMyPermissions();

  if (!module) {
    return <div className="text-sm text-muted-foreground">Loading module…</div>;
  }

  const myPerm = perms.permFor(module.id);
  if (!perms.loading && myPerm === null) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <div className="text-base font-semibold text-foreground">No access</div>
        <div className="mt-1 text-sm text-muted-foreground">
          You don't have permission to view this module. Ask an admin to grant access.
        </div>
      </div>
    );
  }
  const canEdit = myPerm === "edit";

  return (
    <div className="space-y-6">
      {/* Hero banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#1e3a5f]/20 bg-gradient-to-br from-[#0f1b3d] via-[#15264a] to-[#1e3a5f] p-4 text-white shadow-sm sm:p-5">
        {/* decorative grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage:
              "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)",
            backgroundSize: "32px 32px",
          }}
        />
        {/* glow */}
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#3b6fa0]/30 blur-3xl" />

        <div className="relative z-10 flex flex-wrap items-center gap-4">
          <div className="flex min-w-0 flex-[9] items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 text-xl ring-1 ring-white/15 backdrop-blur-sm">
              <span aria-hidden>{module.icon ?? "📦"}</span>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9bb8d4]">
                Module · {module.slug}
              </div>
              <h1 className="font-display mt-0.5 truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
                {module.name}
              </h1>
            </div>
          </div>

          <div className="flex flex-[1] shrink-0 items-center justify-end gap-2">
            {canEdit && <HeroAddActions slug={module.slug} />}
          </div>

          {module.slug !== "yarn" && module.slug !== "cost" && (
            <div className="w-full">
              <ModuleHeaderStats moduleId={module.id} slug={module.slug} />
            </div>
          )}
        </div>
      </div>

      {module.slug === "cost" ? (
        <CostSheetView />
      ) : module.slug === "pipe" ? (
        <PipelineDashboard />
      ) : module.slug === "dash" ? (
        <OwnerDashboard />
      ) : (
        <>
          {module.slug === "dye" ? (
            <DyingKpiBoard />
          ) : module.slug === "size" ? (
            <SizingKpiBoard />
          ) : module.slug === "yarn" ? (
            <YarnKpiCards
              moduleId={module.id}
              startDate={yarnStart}
              endDate={yarnEnd}
              searchQuery={yarnSearch}
            />
          ) : (
            <WidgetGrid moduleId={module.id} />
          )}

          {tables.map((t) => (
            <ModuleTable
              key={t.id}
              module={module}
              table={t}
              kpis={kpis}
              canEdit={canEdit}
              onChanged={() => qc.invalidateQueries({ queryKey: ["data_rows", t.id] })}
              sharedFilters={
                module.slug === "yarn"
                  ? {
                      startDate: yarnStart,
                      endDate: yarnEnd,
                      searchQuery: yarnSearch,
                      setStartDate: setYarnStart,
                      setEndDate: setYarnEnd,
                      setSearchQuery: setYarnSearch,
                    }
                  : undefined
              }
            />
          ))}
        </>
      )}
    </div>
  );
}

function HeroAddActions(props: { slug: string }) {
  const { slug } = props;
  const navigate = useNavigate();
  function trigger(token: string) {
    navigate({
      to: "/app/m/$slug",
      params: { slug },
      search: { action: token + "-" + Date.now() } as never,
      replace: true,
    });
  }
  const btnPrimary =
    "inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-[#0f1b3d] shadow-sm transition-all hover:bg-white/90 active:scale-[0.97]";
  const btnSecondary =
    "inline-flex items-center gap-1 rounded-lg border border-white/40 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-white/20 active:scale-[0.97]";

  if (slug === "dye" || slug === "size") {
    return (
      <>
        <button onClick={() => trigger("new")} className={btnPrimary}>
          <Plus className="h-3.5 w-3.5" /> In-House
        </button>
        <button onClick={() => trigger("new-out")} className={btnSecondary}>
          <Plus className="h-3.5 w-3.5" /> Out-Source
        </button>
      </>
    );
  }
  if (slug === "pakkal") {
    return (
      <button onClick={() => trigger("new")} className={btnPrimary}>
        <Plus className="h-3.5 w-3.5" /> Weaver Entry
      </button>
    );
  }
  if (slug === "pipe" || slug === "dash" || slug === "cost") return null;
  return (
    <button onClick={() => trigger("new")} className={btnPrimary}>
      <Plus className="h-3.5 w-3.5" /> Add Entry
    </button>
  );
}

type SharedFilters = {
  startDate: string;
  endDate: string;
  searchQuery: string;
  setStartDate: (v: string) => void;
  setEndDate: (v: string) => void;
  setSearchQuery: (v: string) => void;
};

function ModuleTable({ module, table, kpis, canEdit, onChanged, sharedFilters }: { module: Module; table: TableDef; kpis: Kpi[]; canEdit: boolean; onChanged: () => void; sharedFilters?: SharedFilters }) {
  const qc = useQueryClient();
  const search = useSearch({ strict: false }) as { action?: string };
  const slug = module.slug;

  const { data: columns = [] } = useQuery({
    queryKey: ["columns", table.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("columns").select("*").eq("table_id", table.id).order("sort_order");
      if (error) throw error;
      return data as Column[];
    },
  });

  const { data: rows = [] } = useQuery({
    queryKey: ["data_rows", table.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows").select("*").eq("table_id", table.id).order("sort_order").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => ({ id: r.id, values: (r.values as Row) ?? {}, sort_order: r.sort_order })) as DataRow[];
    },
  });

  // For Weaver Pay & Pakkal, pull Production Flow rows so a Bill No can resolve to a job
  // (weaver, design, pakkal metre, etc.).
  const PF_TABLE_ID = "1bbef867-774b-484f-a3c9-5cea0d9de24d";
  const { data: pfRows = [] } = useQuery({
    queryKey: ["data_rows", PF_TABLE_ID, "wp-join"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows").select("values").eq("table_id", PF_TABLE_ID).order("sort_order").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => (r.values ?? {}) as Row);
    },
    enabled: module.slug === "wp" || module.slug === "pakkal",
  });

  // For Production Flow, pull Pakkal rows so a Bill No can resolve to a Pakkal source
  // (used by the live Pakkal Meter allocation breakup).
  const PAKKAL_TABLE_ID = "a3333333-0000-4000-8000-000000000010";
  const { data: pakkalRows = [] } = useQuery({
    queryKey: ["data_rows", PAKKAL_TABLE_ID, "pf-join"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows").select("values").eq("table_id", PAKKAL_TABLE_ID).order("sort_order").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => (r.values ?? {}) as Row);
    },
    enabled: module.slug === "pf",
  });

  // For Pakkal, also pull Sizing + Dying yellow_list values so the dropdown covers every upstream bill.
  const SIZE_TABLE_ID = "4d720b99-c38d-4d65-89d3-321d85627274";
  const DYE_TABLE_ID = "73b04753-5f7b-4df1-be0b-5d6989734f4e";
  const { data: extraBillOptions = [] } = useQuery({
    queryKey: ["data_rows", "pakkal-extra-bills"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows")
        .select("values")
        .in("table_id", [SIZE_TABLE_ID, DYE_TABLE_ID]);
      if (error) throw error;
      const set = new Set<string>();
      for (const r of data ?? []) {
        const v = String(((r.values as Row | null)?.yellow_list ?? "")).trim();
        if (v) set.add(v);
      }
      return Array.from(set);
    },
    enabled: module.slug === "pakkal",
  });

  // For Orders & Dispatch: pull inventory rows so Color can be restricted to in-stock items and Qty validated.
  const INV_TABLE_ID_Q = "b6263878-99bf-4c12-9a3c-428481717a9e";
  const { data: invRows = [] } = useQuery({
    queryKey: ["data_rows", INV_TABLE_ID_Q, "ord-join"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows").select("values").eq("table_id", INV_TABLE_ID_Q).order("sort_order").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => (r.values ?? {}) as Row);
    },
    enabled: module.slug === "ord" || module.slug === "disp",
  });

  // For Dispatch: pull Orders rows so the form can pick an order to dispatch.
  const ORD_TABLE_ID_Q = "c1d2e3f4-0002-4000-8000-000000000002";
  const { data: ordRows = [] } = useQuery({
    queryKey: ["data_rows", ORD_TABLE_ID_Q, "disp-join"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows").select("id, values").eq("table_id", ORD_TABLE_ID_Q).order("sort_order").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...((r.values ?? {}) as Row), __order_row_id: r.id })) as Row[];
    },
    enabled: module.slug === "disp",
  });

  // For Inventory: pull raw yarn rows so they can be shown inside the inventory dashboard.
  const YARN_TABLE_ID = "8f0dafcf-1a4f-406a-80a3-fd4d6628821b";
  const { data: yarnRows = [] } = useQuery({
    queryKey: ["data_rows", YARN_TABLE_ID, "inv-join"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows").select("values").eq("table_id", YARN_TABLE_ID).order("sort_order").order("created_at");
      if (error) throw error;
      return (data ?? []).map((r) => (r.values ?? {}) as Row);
    },
    enabled: module.slug === "inv",
  });

  // Compute display values incl. formula columns
  const computedRows = useMemo(() => {
    const plain = rows.map((r) => r.values);
    return rows.map((r, idx) => {
      const v: Row = { ...r.values };
      for (const c of columns) {
        if (c.data_type === "formula" && c.formula) {
          v[c.key] = evalRowFormula(c.formula, v, idx, plain);
        }
      }
      return { ...r, values: v };
    });
  }, [rows, columns]);

  // Option lists for select columns
  const selectIds = columns.filter((c) => (c.data_type === "select" || c.data_type === "color_alloc" || c.data_type === "pakkal_details" || c.data_type === "ord_items" || c.data_type === "disp_items") && c.options_list_id).map((c) => c.options_list_id!);
  // Pakkal Supplier mode uses a separate "Pakkal Names" list that no column references directly.
  if (module.slug === "pakkal") {
    selectIds.push("c1111111-0000-4000-8000-000000000002"); // Pakkal Names
    selectIds.push("c1111111-0000-4000-8000-000000000004"); // Pakkal Suppliers
  }
  // Dye bulk dialog needs Colours, Main Category and Process lists.
  if (module.slug === "dye") {
    selectIds.push(
      "3e9778f1-a658-49c4-930d-74024c1e7d53", // Colours
      "d1111111-0000-4000-8000-000000000010", // Dye Main Category
      "d1111111-0000-4000-8000-000000000011", // Dye Process
      "b1111111-0000-4000-8000-000000000001", // Person
    );
  }
  const { data: optionValues = [] } = useQuery({
    queryKey: ["option_values", selectIds.sort().join(",")],
    queryFn: async () => {
      if (selectIds.length === 0) return [];
      const { data, error } = await supabase
        .from("option_values").select("id, list_id, value, sort_order, is_active")
        .in("list_id", selectIds).eq("is_active", true).order("sort_order");
      if (error) throw error;
      return data ?? [];
    },
    enabled: selectIds.length > 0,
  });
  const optsByList = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const o of optionValues) (m[o.list_id] ??= []).push(o.value);
    return m;
  }, [optionValues]);

  // Hide auto-managed timestamp columns from the size table view (shown inline with checkbox).
  const displayColumns = useMemo<Column[]>(() => {
    if (module.slug === "size") {
      const hidden = new Set(["sizing1_at", "sizing2_at", "sizing3_at", "finished_at"]);
      return columns.filter((c) => !c.hidden && !hidden.has(c.key));
    }

    if (module.slug === "pf") {
      const hidden = new Set(["start_date_at", "end_date_at"]);
      return columns.filter((c) => !c.hidden && !hidden.has(c.key));
    }
    if (module.slug === "dye") {
      const hidden = new Set(["day1_at", "day2_at", "day3_at"]);
      return columns.filter((c) => !c.hidden && !hidden.has(c.key));
    }
    return columns.filter((c) => !c.hidden);
  }, [columns, module.slug]);




  const confirm = useConfirm();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"add" | "edit">("add");
  const [pfBatchOpen, setPfBatchOpen] = useState(false);
  const [wpBatchOpen, setWpBatchOpen] = useState(false);
  const [pakkalSupplierBatchOpen, setPakkalSupplierBatchOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Row>({});
  const [stageFilter, setStageFilter] = useState<string>("");
  const [designFilter, setDesignFilter] = useState<string>("");
  const [weaverFilter, setWeaverFilter] = useState<string>("");
  const [localStartDate, setLocalStartDate] = useState<string>("");
  const [localEndDate, setLocalEndDate] = useState<string>("");
  const [localSearchQuery, setLocalSearchQuery] = useState<string>("");
  const startDate = sharedFilters ? sharedFilters.startDate : localStartDate;
  const endDate = sharedFilters ? sharedFilters.endDate : localEndDate;
  const searchQuery = sharedFilters ? sharedFilters.searchQuery : localSearchQuery;
  const setStartDate = sharedFilters ? sharedFilters.setStartDate : setLocalStartDate;
  const setEndDate = sharedFilters ? sharedFilters.setEndDate : setLocalEndDate;
  const setSearchQuery = sharedFilters ? sharedFilters.setSearchQuery : setLocalSearchQuery;
  const [sourceFilter, setSourceFilter] = useState<"all" | "in" | "out">("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "boiling" | "dyeing">("all");
  const [viewMode, setViewMode] = useState<"table" | "status">("table");
  const [shareState, setShareState] = useState<{ open: boolean; filename: string | null; text: string }>(
    { open: false, filename: null, text: "" },
  );
  const [dyeBulkOpen, setDyeBulkOpen] = useState(false);
  const [outsourceBulkOpen, setOutsourceBulkOpen] = useState(false);
  const [sizeBulkOpen, setSizeBulkOpen] = useState(false);
  const [sizeOutsourceBulkOpen, setSizeOutsourceBulkOpen] = useState(false);
  const [editingInHouseRow, setEditingInHouseRow] = useState<{ id: string; values: Record<string, unknown> } | null>(null);
  const [editingOutsourceRow, setEditingOutsourceRow] = useState<{ id: string; values: Record<string, unknown> } | null>(null);
  const [editingSizeInHouseRow, setEditingSizeInHouseRow] = useState<{ id: string; values: Record<string, unknown> } | null>(null);
  const [editingSizeOutsourceRow, setEditingSizeOutsourceRow] = useState<{ id: string; values: Record<string, unknown> } | null>(null);
  const [sizingLinkOpen, setSizingLinkOpen] = useState(false);

  const isInv = module.slug === "inv";
  const isWp = module.slug === "wp";

  const wpJobsByKey = useMemo(() => {
    if (!isWp) return new Map<string, Job>();
    const list = buildJobsFromRows(rows.map((r) => r.values), pfRows);
    return new Map(list.map((j) => [j.key, j]));
  }, [isWp, rows, pfRows]);

  const handleExportWpRow = (raw: Row) => {
    const key = jobKey(raw.bill_no, raw.pt_no);
    const job = wpJobsByKey.get(key);
    if (!job) {
      toast.error("Could not find job for this row");
      return;
    }
    const filename = downloadJobPdf(job);
    setShareState({ open: true, filename, text: jobSummaryText(job) });
  };
  const hasDateCol = useMemo(() => columns.some((c) => c.key === "date"), [columns]);
  const stageOpts = useMemo(() => {
    const col = columns.find((c) => c.key === "stage");
    return col?.options_list_id ? optsByList[col.options_list_id] ?? [] : [];
  }, [columns, optsByList]);
  const designOpts = useMemo(() => {
    const col = columns.find((c) => c.key === "design");
    return col?.options_list_id ? optsByList[col.options_list_id] ?? [] : [];
  }, [columns, optsByList]);
  const weaverOpts = useMemo(() => {
    const col = columns.find((c) => c.key === "weaver");
    return col?.options_list_id ? optsByList[col.options_list_id] ?? [] : [];
  }, [columns, optsByList]);
  const hasWeaverCol = weaverOpts.length > 0;

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isDyeMod = module.slug === "dye";
    const isSizeMod = module.slug === "size";
    const isYarnMod = module.slug === "yarn";
    return computedRows.filter((r) => {
      if (isYarnMod && String(r.values?.status ?? "") === "Available in Boiling & Dyeing") return false;
      if (isInv && stageFilter && String(r.values?.stage ?? "") !== stageFilter) return false;
      if (isInv && designFilter && String(r.values?.design ?? "") !== designFilter) return false;
      if (hasWeaverCol && weaverFilter && String(r.values?.weaver ?? "") !== weaverFilter) return false;
      if ((isDyeMod || isSizeMod) && sourceFilter !== "all") {
        const isOut = isSizeMod
          ? r.values?.source === "Out-Source"
          : r.values?.out_type === "Out-Source";
        if (sourceFilter === "out" && !isOut) return false;
        if (sourceFilter === "in" && isOut) return false;
      }
      if (isDyeMod && categoryFilter !== "all") {
        const cat = String(r.values?.main_category ?? "").trim().toLowerCase();
        const normalized = cat === "dying" ? "dyeing" : cat;
        if (normalized !== categoryFilter) return false;
      }
      if (hasDateCol && (startDate || endDate)) {
        const d = String(r.values?.date ?? "").slice(0, 10);
        if (!d) return false;
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
      }
      if (q) {
        // Yellow List quick keyword
        if (q === "yellow list" || q === "yellow") {
          if (!r.values?.yellow_list) return false;
        } else {
          const hay = Object.entries(r.values ?? {})
            .filter(([k]) => !k.endsWith("_at"))
            .map(([k, v]) => {
              if (k === "yellow_list") return v ? "yellow list" : "";
              if (v === true) return "yes";
              if (v === false) return "";
              return v == null ? "" : String(v);
            })
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
      }
      return true;
    });
  }, [computedRows, isInv, stageFilter, designFilter, hasWeaverCol, weaverFilter, hasDateCol, startDate, endDate, searchQuery, module.slug, sourceFilter, categoryFilter]);

  // --- Column visibility (persisted per table) ---
  const colVisStorageKey = `colvis:${table.id}`;
  const defaultHiddenCols = useMemo<string[]>(() => {
    if (module.slug === "dye") {
      return ["sno", "process", "day1", "day2", "day3", "outsource_amount", "line_total"];
    }
    if (module.slug === "yarn") {
      return ["sno"];
    }
    return [];
  }, [module.slug]);
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set(defaultHiddenCols);
    try {
      const raw = window.localStorage.getItem(colVisStorageKey);
      return new Set(raw ? (JSON.parse(raw) as string[]) : defaultHiddenCols);
    } catch {
      return new Set(defaultHiddenCols);
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem(colVisStorageKey, JSON.stringify([...hiddenCols]));
    } catch {
      // ignore quota / privacy errors
    }
  }, [hiddenCols, colVisStorageKey]);
  const visibleColumns = useMemo(
    () => displayColumns.filter((c) => !hiddenCols.has(c.key)),
    [displayColumns, hiddenCols],
  );

  // --- Row-index (#) sort & filter (Yarn only) ---
  const isYarn = module.slug === "yarn";
  const [rowIdxSort, setRowIdxSort] = useState<"none" | "asc" | "desc">("none");
  const [rowIdxFilter, setRowIdxFilter] = useState<string>("");
  const indexById = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r, i) => m.set(r.id, i + 1));
    return m;
  }, [rows]);
  const sortedFilteredRows = useMemo(() => {
    if (!isYarn) return filteredRows;
    let out = filteredRows;
    const f = rowIdxFilter.trim();
    if (f) {
      const range = f.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const lo = Math.min(+range[1], +range[2]);
        const hi = Math.max(+range[1], +range[2]);
        out = out.filter((r) => {
          const n = indexById.get(r.id) ?? 0;
          return n >= lo && n <= hi;
        });
      } else if (/^\d+$/.test(f)) {
        const n = +f;
        out = out.filter((r) => (indexById.get(r.id) ?? 0) === n);
      }
    }
    if (rowIdxSort !== "none") {
      out = [...out].sort((a, b) => {
        const ai = indexById.get(a.id) ?? 0;
        const bi = indexById.get(b.id) ?? 0;
        return rowIdxSort === "asc" ? ai - bi : bi - ai;
      });
    }
    return out;
  }, [isYarn, filteredRows, rowIdxFilter, rowIdxSort, indexById]);

  // --- Pagination ---
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const pageCount = Math.max(1, Math.ceil(sortedFilteredRows.length / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const pagedRows = useMemo(
    () => sortedFilteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sortedFilteredRows, safePage, pageSize],
  );
  useEffect(() => {
    setPage(1);
  }, [sortedFilteredRows.length, searchQuery, startDate, endDate, stageFilter, designFilter, weaverFilter, sourceFilter, categoryFilter, pageSize, rowIdxSort, rowIdxFilter]);




  const INV_TABLE_ID = "b6263878-99bf-4c12-9a3c-428481717a9e";
  const WP_TABLE_ID = "d109fd70-1b4d-482e-8618-353f5429aa9b";
  const upsertRow = useMutation({
    mutationFn: async ({ values, rowId }: { values: Row; rowId: string | null }) => {
      // Pakkal: derive PT end page, excess, hold from PF requirement + prior rows.
      let finalValues: Row = values;
      let derivedExcess = 0;
      let derivedRow: Row | null = null;
      if (module.slug === "pakkal") {
        const priorPakkalRows = rows
          .filter((r) => r.id !== rowId)
          .map((r) => ({ ...(r.values as Row), id: r.id }));
        const d = derivePakkal({
          values,
          pfRows,
          pakkalRows: priorPakkalRows,
          editingRowId: rowId,
        });
        finalValues = applyDerivedToValues(values, d);
        derivedExcess = d.excess_meter;
      }

      // Dispatch: summarise items[] into top-level design/color/qty so list
      // view, search, and the public tracking RPC keep working.
      if (module.slug === "disp") {
        const items = Array.isArray(finalValues.items)
          ? (finalValues.items as Array<{ design?: string; color?: string; qty?: number | null }>)
          : [];
        if (items.length > 0) {
          const uniq = (key: "design" | "color") => {
            const seen = new Set<string>();
            const out: string[] = [];
            for (const it of items) {
              const v = String(it?.[key] ?? "").trim();
              if (!v || seen.has(v)) continue;
              seen.add(v);
              out.push(v);
            }
            return out.join(", ");
          };
          const totalQty = items.reduce((s, it) => s + (Number(it?.qty) || 0), 0);
          finalValues = {
            ...finalValues,
            design: uniq("design"),
            color: uniq("color"),
            qty: totalQty,
          };
        }
      }

      // Weaver Pay: prevent duplicate Inward Bill No for the same (bill_no, pt_no).
      if (module.slug === "wp") {
        const t = String(finalValues.type ?? "");
        const isInward = t === "Inward" || t === "Inward + Payment";
        const inwardNo = String(finalValues.saree_bill_no ?? "").trim();
        const billNo = String(finalValues.bill_no ?? "").trim();
        const ptNo = String(finalValues.pt_no ?? "").trim();
        if (isInward && inwardNo && (billNo || ptNo)) {
          const dup = rows.find((r) => {
            if (r.id === rowId) return false;
            const v = (r.values ?? {}) as Row;
            const vt = String(v.type ?? "");
            const vIsInward = vt === "Inward" || vt === "Inward + Payment";
            if (!vIsInward) return false;
            return (
              String(v.saree_bill_no ?? "").trim() === inwardNo &&
              String(v.bill_no ?? "").trim() === billNo &&
              String(v.pt_no ?? "").trim() === ptNo
            );
          });
          if (dup) {
            throw new Error(
              `Duplicate Inward Bill No "${inwardNo}" already exists for Bill ${billNo || "—"} · Page ${ptNo || "—"}. Entry not allowed.`,
            );
          }
        }
      }

      let savedRowId: string | null = rowId;
      if (rowId) {
        // Dispatch: keep status in sync with LR No on edit too.
        if (module.slug === "disp") {
          const hasLr = !!String(finalValues.lr_no ?? "").trim();
          finalValues = { ...finalValues, status: hasLr ? "Delivered" : "Dispatched" };
        }
        const { error } = await supabase
          .from("data_rows")
          .update({ values: finalValues as never, updated_at: new Date().toISOString() })
          .eq("id", rowId);
        if (error) throw error;
        derivedRow = finalValues;
      } else {
        const next = (rows[rows.length - 1]?.sort_order ?? 0) + 1;
        const sno = (rows.length + 1).toString();
        const seeded: Row = { ...finalValues };
        if (columns.find((c) => c.key === "sno") && !seeded.sno) seeded.sno = sno;
        if (columns.find((c) => c.key === "date") && !seeded.date) {
          seeded.date = new Date().toISOString().slice(0, 10);
        }
        // Orders: auto-generate Order No as SG-NN based on existing rows.
        if (module.slug === "ord" && !String(seeded.order_no ?? "").trim()) {
          let maxN = 0;
          for (const r of rows) {
            const v = String((r.values as Row)?.order_no ?? "");
            const m = /^SG-(\d+)$/i.exec(v.trim());
            if (m) {
              const n = parseInt(m[1], 10);
              if (Number.isFinite(n) && n > maxN) maxN = n;
            }
          }
          seeded.order_no = `SG-${String(maxN + 1).padStart(2, "0")}`;
        }
        // Orders: default status to "In Progress" on creation.
        if (module.slug === "ord" && !String(seeded.status ?? "").trim()) {
          seeded.status = "In Progress";
        }
        // Dispatch: auto status based on LR No presence.
        if (module.slug === "disp") {
          const hasLr = !!String(seeded.lr_no ?? "").trim();
          seeded.status = hasLr ? "Delivered" : "Dispatched";
          // Auto-generate Dispatch No as SG-NNN starting at SG-101.
          if (!String(seeded.dispatch_no ?? "").trim()) {
            let maxN = 100;
            for (const r of rows) {
              const v = String((r.values as Row)?.dispatch_no ?? "");
              const m = /^SG-(\d+)$/i.exec(v.trim());
              if (m) {
                const n = parseInt(m[1], 10);
                if (Number.isFinite(n) && n > maxN) maxN = n;
              }
            }
            seeded.dispatch_no = `SG-${String(maxN + 1).padStart(3, "0")}`;
          }
        }
        const { data: inserted, error } = await supabase
          .from("data_rows")
          .insert({ table_id: table.id, sort_order: next, values: seeded as never })
          .select("id")
          .single();
        if (error) throw error;
        savedRowId = inserted?.id ?? null;
        derivedRow = seeded;

        // Weaver Pay → Inventory: when a delivery is recorded, push sarees into Inventory as Stock In.
        if (module.slug === "wp") {
          const t = String(seeded.type ?? "");
          const qty = Number(seeded.sarees_delivered) || 0;
          const isInward = t === "Inward" || t === "Inward + Payment";
          if (isInward && qty > 0) {
            const invRow: Row = {
              date: seeded.date,
              design: seeded.design ?? "",
              color_item: seeded.color ?? "",
              weaver: seeded.weaver ?? "",
              qty,
              in_qty: qty,
              out_qty: 0,
              remarks: `Weaver Pay · Bill ${seeded.bill_no ?? "—"} · Page ${seeded.pt_no ?? "—"}`,
            };
            const { data: lastInv } = await supabase
              .from("data_rows")
              .select("sort_order")
              .eq("table_id", INV_TABLE_ID)
              .order("sort_order", { ascending: false })
              .limit(1);
            const nextInv = ((lastInv?.[0]?.sort_order as number | undefined) ?? 0) + 1;
            await supabase
              .from("data_rows")
              .insert({ table_id: INV_TABLE_ID, sort_order: nextInv, values: invRow as never });
          }
        }

        // Orders → Inventory: when an order line is placed, deduct from inventory as Stock Out.
        if (module.slug === "ord") {
          const qty = Number(seeded.qty) || 0;
          if (qty > 0) {
            const invRow: Row = {
              date: seeded.date,
              design: seeded.design ?? "",
              color_item: seeded.color ?? "",
              weaver: "",
              qty,
              in_qty: 0,
              out_qty: qty,
              remarks: `Order ${seeded.order_no ?? "—"} · ${seeded.customer_name ?? "Customer"}`,
            };
            const { data: lastInv } = await supabase
              .from("data_rows")
              .select("sort_order")
              .eq("table_id", INV_TABLE_ID)
              .order("sort_order", { ascending: false })
              .limit(1);
            const nextInv = ((lastInv?.[0]?.sort_order as number | undefined) ?? 0) + 1;
            await supabase
              .from("data_rows")
              .insert({ table_id: INV_TABLE_ID, sort_order: nextInv, values: invRow as never });
          }
        }

      }
      // Dispatch (insert OR update) → Inventory + Orders status sync.
      if (module.slug === "disp" && savedRowId) {
        const seeded: Row = rowId ? finalValues : (derivedRow as Row);
        const orderNo = String(seeded.order_no ?? "").trim();
        if (orderNo) {
          const ORD_TABLE_ID_X = "c1d2e3f4-0002-4000-8000-000000000002";
          const { data: matches } = await supabase
            .from("data_rows")
            .select("id, values")
            .eq("table_id", ORD_TABLE_ID_X)
            .filter("values->>order_no", "eq", orderNo);
          const hasLr = !!String(seeded.lr_no ?? "").trim();
          const newStatus = hasLr ? "Delivered" : "Dispatched";
          for (const m of matches ?? []) {
            const v = { ...((m.values as Row) ?? {}), status: newStatus };
            await supabase
              .from("data_rows")
              .update({ values: v as never, updated_at: new Date().toISOString() })
              .eq("id", m.id);
          }
        }

        // Remove any prior inventory rows tagged with this dispatch (edit case).
        await supabase
          .from("data_rows")
          .delete()
          .eq("table_id", INV_TABLE_ID)
          .filter("values->>source_dispatch_id", "eq", savedRowId);

        // Re-insert deductions for current items.
        const items = Array.isArray(seeded.items)
          ? (seeded.items as Array<{ design?: string; color?: string; qty?: number | null }>)
          : [];
        const validItems = items.filter(
          (it) => String(it?.design ?? "").trim() && String(it?.color ?? "").trim() && (Number(it?.qty) || 0) > 0,
        );
        if (validItems.length > 0) {
          const { data: lastInv } = await supabase
            .from("data_rows")
            .select("sort_order")
            .eq("table_id", INV_TABLE_ID)
            .order("sort_order", { ascending: false })
            .limit(1);
          let nextInv = ((lastInv?.[0]?.sort_order as number | undefined) ?? 0) + 1;
          const invRows: Array<{ table_id: string; sort_order: number; values: Row }> = [];
          for (const it of validItems) {
            const q = Number(it.qty) || 0;
            invRows.push({
              table_id: INV_TABLE_ID,
              sort_order: nextInv++,
              values: {
                date: seeded.date,
                design: String(it.design ?? ""),
                color_item: String(it.color ?? ""),
                weaver: "",
                qty: q,
                in_qty: 0,
                out_qty: q,
                source_dispatch_id: savedRowId,
                remarks: `Dispatch ${seeded.dispatch_no ?? "—"} · ${seeded.buyer_name ?? ""}`.trim(),
              } as Row,
            });
          }
          await supabase.from("data_rows").insert(invRows as never);
        }
      }


      // Pakkal → Weaver Pay: auto upsert a "Pakkal Hold" event when excess > 0.
      // Idempotent via source_pakkal_id so re-saving the same Pakkal row updates
      // (rather than duplicates) the WP event.
      if (module.slug === "pakkal" && savedRowId && derivedRow) {
        const { data: existing } = await supabase
          .from("data_rows")
          .select("id")
          .eq("table_id", WP_TABLE_ID)
          .filter("values->>source_pakkal_id", "eq", savedRowId)
          .maybeSingle();

        if (derivedExcess > 0) {
          const wpValues: Row = {
            date: derivedRow.date ?? new Date().toISOString().slice(0, 10),
            type: "Pakkal Hold",
            bill_no: derivedRow.bill_no ?? "",
            pt_no: derivedRow.pt_no ?? "",
            weaver: derivedRow.weaver ?? "",
            design: derivedRow.design ?? "",
            hold_meter: derivedExcess,
            source_pakkal_id: savedRowId,
            remarks: `Auto: ${derivedExcess} m hold from Pakkal entry`,
          };
          if (existing?.id) {
            await supabase
              .from("data_rows")
              .update({ values: wpValues as never, updated_at: new Date().toISOString() })
              .eq("id", existing.id);
          } else {
            const { data: lastWp } = await supabase
              .from("data_rows")
              .select("sort_order")
              .eq("table_id", WP_TABLE_ID)
              .order("sort_order", { ascending: false })
              .limit(1);
            const nextWp = ((lastWp?.[0]?.sort_order as number | undefined) ?? 0) + 1;
            await supabase
              .from("data_rows")
              .insert({ table_id: WP_TABLE_ID, sort_order: nextWp, values: wpValues as never });
          }
        } else if (existing?.id) {
          // Excess dropped to zero — remove the stale hold event.
          await supabase.from("data_rows").delete().eq("id", existing.id);
        }
      }
    },
    onSuccess: () => {
      const wasEdit = editingRowId !== null;
      setDialogOpen(false);
      setEditingRowId(null);
      onChanged();
      qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
      qc.invalidateQueries({ queryKey: ["data_rows", INV_TABLE_ID] });
      qc.invalidateQueries({ queryKey: ["data_rows", WP_TABLE_ID] });
      qc.invalidateQueries({ queryKey: ["data_rows", "c1d2e3f4-0002-4000-8000-000000000002"] });
      qc.invalidateQueries({ queryKey: ["widget_rows"] });
      qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
      toast.success(wasEdit ? "Row updated" : "Row added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Production Flow batch insert: one row per Entry block, all sharing the global Date.
  const bulkInsertPfRows = useMutation({
    mutationFn: async (batch: Row[]) => {
      let nextSort = (rows[rows.length - 1]?.sort_order ?? 0) + 1;
      let nextSno = rows.length + 1;
      let savedCount = 0;
      for (const values of batch) {
        const seeded: Row = { ...values };
        if (columns.find((c) => c.key === "sno") && !seeded.sno) seeded.sno = String(nextSno);
        if (columns.find((c) => c.key === "date") && !seeded.date) {
          seeded.date = new Date().toISOString().slice(0, 10);
        }
        const { error } = await supabase
          .from("data_rows")
          .insert({ table_id: table.id, sort_order: nextSort, values: seeded as never });
        if (error) {
          throw new Error(`Saved ${savedCount} of ${batch.length} entries — entry ${savedCount + 1} failed: ${error.message}`);
        }
        nextSort += 1;
        nextSno += 1;
        savedCount += 1;
      }
      return savedCount;
    },
    onSuccess: (count) => {
      setPfBatchOpen(false);
      onChanged();
      qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
      qc.invalidateQueries({ queryKey: ["widget_rows"] });
      qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
      toast.success(`Added ${count} ${count === 1 ? "entry" : "entries"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Pakkal Supplier batch insert: one row per entry block, all sharing the global Date.
  const bulkInsertPakkalSupplierRows = useMutation({
    mutationFn: async (batch: Row[]) => {
      let nextSort = (rows[rows.length - 1]?.sort_order ?? 0) + 1;
      let nextSno = rows.length + 1;
      let savedCount = 0;
      for (const values of batch) {
        const seeded: Row = { ...values, entry_type: "Supplier" };
        if (columns.find((c) => c.key === "sno") && !seeded.sno) seeded.sno = String(nextSno);
        if (columns.find((c) => c.key === "date") && !seeded.date) {
          seeded.date = new Date().toISOString().slice(0, 10);
        }
        const { error } = await supabase
          .from("data_rows")
          .insert({ table_id: table.id, sort_order: nextSort, values: seeded as never });
        if (error) {
          throw new Error(`Saved ${savedCount} of ${batch.length} entries — entry ${savedCount + 1} failed: ${error.message}`);
        }
        nextSort += 1;
        nextSno += 1;
        savedCount += 1;
      }
      return savedCount;
    },
    onSuccess: (count) => {
      setPakkalSupplierBatchOpen(false);
      onChanged();
      qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
      qc.invalidateQueries({ queryKey: ["widget_rows"] });
      qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
      toast.success(`Added ${count} supplier ${count === 1 ? "entry" : "entries"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  // Weaver Pay batch insert: one row per Entry block, all sharing the global Date.
  const bulkInsertWpRows = useMutation({
    mutationFn: async (batch: Row[]) => {
      // Build set of existing (bill|pt|inward) keys for Inward rows already saved.
      const keyOf = (bill: string, pt: string, inward: string) =>
        `${bill}||${pt}||${inward}`;
      const existing = new Set<string>();
      for (const r of rows) {
        const v = (r.values ?? {}) as Row;
        const vt = String(v.type ?? "");
        if (vt !== "Inward" && vt !== "Inward + Payment") continue;
        const inward = String(v.saree_bill_no ?? "").trim();
        if (!inward) continue;
        existing.add(
          keyOf(
            String(v.bill_no ?? "").trim(),
            String(v.pt_no ?? "").trim(),
            inward,
          ),
        );
      }

      let nextSort = (rows[rows.length - 1]?.sort_order ?? 0) + 1;
      let nextSno = rows.length + 1;
      let savedCount = 0;
      for (const values of batch) {
        const seeded: Row = { ...values };
        if (columns.find((c) => c.key === "sno") && !seeded.sno) seeded.sno = String(nextSno);
        if (columns.find((c) => c.key === "date") && !seeded.date) {
          seeded.date = new Date().toISOString().slice(0, 10);
        }
        const t = String(seeded.type ?? "");
        const isInward = t === "Inward" || t === "Inward + Payment";
        const inwardNo = String(seeded.saree_bill_no ?? "").trim();
        const billNo = String(seeded.bill_no ?? "").trim();
        const ptNo = String(seeded.pt_no ?? "").trim();
        if (isInward && inwardNo && (billNo || ptNo)) {
          const k = keyOf(billNo, ptNo, inwardNo);
          if (existing.has(k)) {
            throw new Error(
              `Saved ${savedCount} of ${batch.length} — entry ${savedCount + 1}: duplicate Inward Bill No "${inwardNo}" for Bill ${billNo || "—"} · Page ${ptNo || "—"}. Entry not allowed.`,
            );
          }
          existing.add(k);
        }
        const { error } = await supabase
          .from("data_rows")
          .insert({ table_id: table.id, sort_order: nextSort, values: seeded as never });
        if (error) {
          throw new Error(`Saved ${savedCount} of ${batch.length} entries — entry ${savedCount + 1} failed: ${error.message}`);
        }
        nextSort += 1;
        nextSno += 1;
        savedCount += 1;
      }
      return savedCount;
    },
    onSuccess: (count) => {
      setWpBatchOpen(false);
      onChanged();
      qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
      qc.invalidateQueries({ queryKey: ["widget_rows"] });
      qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
      toast.success(`Added ${count} ${count === 1 ? "entry" : "entries"}`);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteRow = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("data_rows").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      onChanged();
      qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
      qc.invalidateQueries({ queryKey: ["widget_rows"] });
      qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
      toast.success("Row deleted");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [issueRow, setIssueRow] = useState<{ id: string; summary: string } | null>(null);
  const issueMutation = useMutation({
    mutationFn: async ({ rowId, millId }: { rowId: string; millId: string }) => {
      const current = rows.find((r) => r.id === rowId);
      const nextValues = {
        ...(current?.values ?? {}),
        status: "Available in Boiling & Dyeing",
        tracking_id: millId,
      };
      const { error } = await supabase
        .from("data_rows")
        .update({ values: nextValues as never, updated_at: new Date().toISOString() })
        .eq("id", rowId);
      if (error) throw error;
    },
    onSuccess: () => {
      setIssueRow(null);
      onChanged();
      qc.invalidateQueries({ queryKey: ["data_rows"] });
      toast.success("Issued to Boiling & Dyeing");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  function openAdd(extra?: Row) {
    // Production Flow uses the batch-entry dialog instead of the single-row form.
    if (module.slug === "pf") {
      setPfBatchOpen(true);
      return;
    }
    if (module.slug === "wp") {
      setWpBatchOpen(true);
      return;
    }
    const seed: Row = { ...(extra ?? {}) };
    if (columns.find((c) => c.key === "date") && !seed.date) {
      seed.date = new Date().toISOString().slice(0, 10);
    }
    setDraft(seed);
    setEditingRowId(null);
    setDialogMode("add");
    setDialogOpen(true);
  }


  // Quick-add from sidebar: ?action=new (or new-<timestamp>) opens the SAME dialog
  // as the in-page primary "+ Add" button for this module. We dedupe via a ref so
  // re-renders don't re-open the dialog, and we DO NOT clear the URL — clearing it
  // would cause a second navigation/render cycle (the "double load" symptom).
  const lastActedAddRef = useRef<string | null>(null);
  useEffect(() => {
    const action = String(search.action ?? "");
    if (!action.startsWith("new")) return;
    if (lastActedAddRef.current === action) return;
    if (!module?.id) return;
    const needsColumns = module.slug !== "dye" && module.slug !== "size";
    if (needsColumns && columns.length === 0) return;
    if (dialogOpen || dyeBulkOpen || sizeBulkOpen || pfBatchOpen || wpBatchOpen || pakkalSupplierBatchOpen) return;

    lastActedAddRef.current = action;

    const isOut = action.startsWith("new-out");
    if (module.slug === "dye") {
      if (isOut) setOutsourceBulkOpen(true);
      else setDyeBulkOpen(true);
    } else if (module.slug === "size") {
      if (isOut) setSizeOutsourceBulkOpen(true);
      else setSizeBulkOpen(true);
    } else if (module.slug === "pakkal") {
      setPakkalSupplierBatchOpen(true);
    } else {
      openAdd();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.action, module?.id, module?.slug, columns.length]);


  function openEdit(rowId: string, raw: Row) {
    if (module.slug === "dye") {
      const outType = String(raw.out_type ?? "").toLowerCase();
      if (outType === "in-house") {
        setEditingInHouseRow({ id: rowId, values: raw });
        return;
      }
      if (outType === "out-source") {
        setEditingOutsourceRow({ id: rowId, values: raw });
        return;
      }
      // Legacy rows without out_type → fall back to generic form.
    }
    if (module.slug === "size") {
      const src = String(raw.source ?? raw.out_type ?? "").toLowerCase();
      if (src === "out-source") {
        setEditingSizeOutsourceRow({ id: rowId, values: raw });
        return;
      }
      // Default sizing edits open the new In-House bulk dialog.
      setEditingSizeInHouseRow({ id: rowId, values: raw });
      return;
    }
    setDraft({ ...raw });
    setEditingRowId(rowId);
    setDialogMode("edit");
    setDialogOpen(true);
  }

  async function handleDelete(rowId: string, index: number) {
    const ok = await confirm({
      title: "Delete this row?",
      description: `Row #${index + 1} will be permanently removed from "${table.name}". This action cannot be undone.`,
      confirmText: "Delete row",
      destructive: true,
    });
    if (ok) deleteRow.mutate(rowId);
  }

  const moduleKpis = kpis;

  return (
    <div className="space-y-3">
      {module.slug === "inv" && (
        <div className="erp-panel p-4">
          <InventoryDashboard rows={computedRows.map((r) => r.values)} yarnRows={yarnRows} />
        </div>
      )}
      {isWp && (
        <div className="erp-panel p-5">
          <WeaverPaySummary rows={filteredRows.map((r) => r.values)} pfRows={pfRows} />
        </div>
      )}
      {module.slug === "size" && (
        <>
          <SizingColorsCard rows={computedRows.map((r) => r.values)} />
          <SizingOutsourceSummary rows={computedRows.map((r) => r.values)} />
        </>
      )}
      {module.slug === "dye" && (
        <DyingOutsourceSummary rows={computedRows.map((r) => r.values)} />
      )}
      {module.slug === "dye" && <AvailableStockPanel />}

      {moduleKpis.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {moduleKpis.map((k, kpiIdx) => {
            const val = evalKpiFormula(k.formula, computedRows.map((r) => r.values));
            const kpiPalette = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
            const accent = k.color || kpiPalette[kpiIdx % kpiPalette.length];
            const stripe = `linear-gradient(180deg, ${accent}, color-mix(in oklab, ${accent} 55%, #0f1b3d))`;
            return (
              <div
                key={k.id}
                className="erp-kpi erp-kpi--sm erp-kpi--color"
                style={{
                  ["--kpi-stripe" as string]: stripe,
                  ["--kpi-accent" as string]: accent,
                }}
              >
                <div className="lbl">{k.label}</div>
                <div className="val">{typeof val === "number" ? (Number.isInteger(val) ? val : val.toFixed(2)) : val || "—"}</div>
                {k.unit && <div className="unit">{k.unit}</div>}
              </div>
            );
          })}
        </div>
      )}

      <div className="erp-panel flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Filters</span>
        {hasDateCol && (
          <>
            <label className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
              />
            </label>
            <label className="flex items-center gap-1.5 text-xs">
              <span className="text-muted-foreground">To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
              />
            </label>
          </>
        )}
        {hasWeaverCol && (
          <label className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Weaver:</span>
            <select
              value={weaverFilter}
              onChange={(e) => setWeaverFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
            >
              <option value="">All</option>
              {weaverOpts.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        )}
        {isInv && designOpts.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Design:</span>
            <select
              value={designFilter}
              onChange={(e) => setDesignFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
            >
              <option value="">All</option>
              {designOpts.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        )}
        {isInv && stageOpts.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Stage:</span>
            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
            >
              <option value="">All</option>
              {stageOpts.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </label>
        )}
        <label className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Search:</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Colour, Yellow List, anything…"
            className="w-56 rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
          />
        </label>
        {(stageFilter || designFilter || weaverFilter || startDate || endDate || searchQuery || sourceFilter !== "all") && (
          <button
            onClick={() => { setStageFilter(""); setDesignFilter(""); setWeaverFilter(""); setStartDate(""); setEndDate(""); setSearchQuery(""); setSourceFilter("all"); }}
            className="ml-auto text-[11px] font-medium text-[#3b6fa0] hover:underline"

          >Clear</button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              title="Show / hide columns"
              className="ml-auto inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
            >
              <Columns3 className="h-3.5 w-3.5" /> Columns
              {hiddenCols.size > 0 && (
                <span className="rounded-full bg-[#3b6fa0]/10 px-1.5 text-[10px] text-[#3b6fa0]">
                  {displayColumns.length - hiddenCols.size}/{displayColumns.length}
                </span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-72 w-56 overflow-y-auto">
            {displayColumns.map((c) => (
              <DropdownMenuCheckboxItem
                key={c.id}
                checked={!hiddenCols.has(c.key)}
                onCheckedChange={(v) => {
                  setHiddenCols((prev) => {
                    const next = new Set(prev);
                    if (v) next.delete(c.key);
                    else next.add(c.key);
                    return next;
                  });
                }}
                onSelect={(e) => e.preventDefault()}
              >
                {c.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="erp-pill bg-muted text-muted-foreground">{filteredRows.length} shown</span>

      </div>

      {(module.slug === "dye" || module.slug === "size") && (
        <div className="erp-panel flex flex-wrap items-center gap-2 px-4 py-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Show:</span>
          <div className="inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5">
            {([
              { v: "all", l: "All" },
              { v: "in", l: "In-House" },
              { v: "out", l: "Out-Source" },
            ] as const).map((opt) => {
              const active = sourceFilter === opt.v;
              return (
                <button
                  key={opt.v}
                  onClick={() => setSourceFilter(opt.v)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                    active
                      ? "bg-[#0f1b3d] text-white shadow-sm"
                      : "text-foreground hover:bg-muted/70"
                  }`}
                >
                  {opt.l}
                </button>
              );
            })}
          </div>
          {module.slug === "dye" && (
            <>
              <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Category:</span>
              <div className="inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5">
                {([
                  { v: "all", l: "All" },
                  { v: "boiling", l: "Boiling" },
                  { v: "dyeing", l: "Dyeing" },
                ] as const).map((opt) => {
                  const active = categoryFilter === opt.v;
                  return (
                    <button
                      key={opt.v}
                      onClick={() => setCategoryFilter(opt.v)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                        active ? "bg-[#0f1b3d] text-white shadow-sm" : "text-foreground hover:bg-muted/70"
                      }`}
                    >
                      {opt.l}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {module.slug === "dye" && (
            <>
              <span className="ml-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">View:</span>
              <div className="inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5">
                {([
                  { v: "table", l: "Table" },
                  { v: "status", l: "Status View" },
                ] as const).map((opt) => {
                  const active = viewMode === opt.v;
                  return (
                    <button
                      key={opt.v}
                      onClick={() => setViewMode(opt.v)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                        active ? "bg-[#0f1b3d] text-white shadow-sm" : "text-foreground hover:bg-muted/70"
                      }`}
                    >
                      {opt.l}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <span className="ml-auto erp-pill bg-muted text-muted-foreground">
            {filteredRows.length} of {computedRows.length}
          </span>
        </div>
      )}


      <div className="erp-panel overflow-hidden">
        <div className="erp-panel-header">
          <div className="flex items-center gap-2">
            <div className="erp-panel-title">{table.name}</div>
            <span className="erp-pill bg-muted text-muted-foreground">{computedRows.length} rows</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] italic text-muted-foreground sm:inline">View only — use the menu to edit</span>
            <button
              type="button"
              onClick={() => {
                if (sortedFilteredRows.length === 0) {
                  toast.error("No rows to export");
                  return;
                }
                try {
                  downloadTablePdf({
                    moduleName: module.name,
                    tableName: table.name,
                    columns: visibleColumns,
                    rows: sortedFilteredRows.map((r) => ({ values: r.values })),
                    startDate,
                    endDate,
                  });
                } catch (e) {
                  console.error(e);
                  toast.error("Failed to generate PDF");
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#1e3a5f]/20 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1e3a5f] shadow-sm transition-all hover:bg-[#e8edf3] active:scale-[0.97]"
              title="Download the rows currently shown as PDF"
            >
              <FileDown className="h-3.5 w-3.5" /> Download PDF
            </button>
            {canEdit && module.slug === "size" && (
              <button
                onClick={() => setSizingLinkOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-all hover:bg-emerald-800 active:scale-[0.97]"
                title="Pick a Dyeing entry to avoid double-entry"
              >↳ Add from Dyeing</button>
            )}
          </div>
        </div>


        {module.slug === "dye" && viewMode === "status" ? (
          <div className="p-2">
            <DyingStatusView
              tableId={table.id}
              rows={pagedRows as Array<{ id: string; values: Record<string, unknown> }>}
              canEdit={canEdit}
              onEdit={(rowId, raw) => openEdit(rowId, raw)}
              onDelete={(rowId) => {
                const origIdx = rows.findIndex((x) => x.id === rowId);
                handleDelete(rowId, origIdx);
              }}
              remarksOptions={optsByList["a1b2c3d4-0001-4000-8000-000000000001"] ?? []}
            />
            {filteredRows.length > 0 && (
              <TablePagination
                page={safePage}
                pageCount={pageCount}
                pageSize={pageSize}
                total={filteredRows.length}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            )}
          </div>
        ) : (<>
        {/* Desktop / tablet: dense table (view-only) */}
        <div className="hidden overflow-x-auto md:block">
          <table className="erp-tbl">
            <thead>
              <tr>
                <th className="erp-sticky-l" style={{ width: isYarn ? 76 : 38 }}>
                  {isYarn ? (
                    <div className="flex flex-col items-stretch gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setRowIdxSort((s) => (s === "none" ? "asc" : s === "asc" ? "desc" : "none"))
                        }
                        title="Sort by row number"
                        aria-label={`Sort by row number (${rowIdxSort})`}
                        className="inline-flex items-center justify-center gap-0.5 rounded hover:bg-white/10"
                      >
                        <span>#</span>
                        <span className="text-[9px] opacity-80">
                          {rowIdxSort === "asc" ? "▲" : rowIdxSort === "desc" ? "▼" : "↕"}
                        </span>
                      </button>
                      <input
                        type="text"
                        value={rowIdxFilter}
                        onChange={(e) => setRowIdxFilter(e.target.value)}
                        placeholder="e.g. 5 or 3-10"
                        aria-label="Filter by row number or range"
                        className="h-5 w-full rounded border border-white/20 bg-white/10 px-1 text-[10px] font-normal text-white placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-white/50"
                      />
                    </div>
                  ) : (
                    "#"
                  )}
                </th>
                {visibleColumns.map((c) => (
                  <th
                    key={c.id}
                    style={
                      c.key === "status" || c.key === "person"
                        ? { minWidth: 140 }
                        : undefined
                    }
                  >
                    {c.label}
                    {c.unit && <div className="mt-0.5 text-[9px] font-normal opacity-80">({c.unit})</div>}
                    {c.role_badge && (
                      <div className="mt-0.5 text-[8px] font-normal" style={{ color: c.role_badge === "in" ? "#9FE1CB" : "#FFB199" }}>
                        {c.role_badge.toUpperCase()}
                      </div>
                    )}
                  </th>
                ))}
                <th className="erp-sticky-r" style={{ width: 44 }}></th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 && (
                <tr><td colSpan={visibleColumns.length + 2} className="py-8 text-muted-foreground">{computedRows.length === 0 ? 'No rows yet. Click "Add row" to start.' : "No rows match the current filters."}</td></tr>
              )}
              {pagedRows.map((r) => {
                const origIdx = rows.findIndex((x) => x.id === r.id);
                const raw = rows[origIdx]?.values ?? {};
                return (
                  <RowView
                    key={r.id}
                    row={r}
                    rawValues={raw}
                    columns={visibleColumns}
                    moduleSlug={module.slug}
                    tableId={table.id}
                    index={origIdx}
                    canEdit={canEdit}
                    onEdit={() => openEdit(r.id, raw)}
                    onDelete={() => handleDelete(r.id, origIdx)}
                    onExportPdf={isWp ? () => handleExportWpRow(raw) : undefined}
                    onIssue={
                      module.slug === "yarn"
                        ? () =>
                            setIssueRow({
                              id: r.id,
                              summary: [raw.sno, raw.bill_no, raw.mill]
                                .filter(Boolean)
                                .map(String)
                                .join(" · "),
                            })
                        : undefined
                    }
                  />
                );
              })}
            </tbody>
          </table>
        </div>


        {/* Mobile: vertical cards (view-only) */}
        <div className="block p-2 md:hidden">
          {filteredRows.length === 0 && (
            <div className="py-8 text-center text-sm text-muted-foreground">{computedRows.length === 0 ? 'No rows yet. Tap "Add row" to start.' : "No rows match the current filters."}</div>
          )}
          {pagedRows.map((r) => {
            const origIdx = rows.findIndex((x) => x.id === r.id);
            const raw = rows[origIdx]?.values ?? {};
            return (
              <RowCardView
                key={r.id}
                row={r}
                columns={visibleColumns}

                moduleSlug={module.slug}
                tableId={table.id}
                index={origIdx}
                canEdit={canEdit}
                onEdit={() => openEdit(r.id, raw)}
                onDelete={() => handleDelete(r.id, origIdx)}
                onExportPdf={isWp ? () => handleExportWpRow(raw) : undefined}
                onIssue={
                  module.slug === "yarn"
                    ? () =>
                        setIssueRow({
                          id: r.id,
                          summary: [raw.sno, raw.bill_no, raw.mill]
                            .filter(Boolean)
                            .map(String)
                            .join(" · "),
                        })
                    : undefined
                }
              />
            );
          })}
          {canEdit && (module.slug === "dye" ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => setDyeBulkOpen(true)}
                className="rounded-lg bg-[#0f1b3d] py-3 text-sm font-semibold text-white shadow-sm shadow-[#0f1b3d]/20 active:scale-[0.98]"
              >+ In-House</button>
              <button
                onClick={() => setOutsourceBulkOpen(true)}
                className="rounded-lg border border-primary py-3 text-sm font-semibold text-foreground active:scale-[0.98]"
              >+ Out-Source</button>
            </div>
          ) : (
            <button
              onClick={() => openAdd()}
              className="mt-3 w-full rounded-lg bg-[#0f1b3d] py-3 text-sm font-semibold text-white shadow-sm shadow-[#0f1b3d]/20 active:scale-[0.98]"
            >+ Add row</button>
          ))}
        </div>

        {filteredRows.length > 0 && (
          <TablePagination
            page={safePage}
            pageCount={pageCount}
            pageSize={pageSize}
            total={filteredRows.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        )}
        </>
        )}
      </div>








      <RowFormDialog
        open={dialogOpen}
        onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditingRowId(null); }}
        mode={dialogMode}
        tableName={table.name}
        moduleSlug={module.slug}
        tableId={table.id}
        columns={columns}
        initial={draft}
        optsByList={optsByList}
        pfRows={pfRows}
        wpRows={isWp ? rows.map((r) => ({ ...(r.values as Row), id: r.id })) : undefined}
        pakkalRows={pakkalRows}
        extraBillOptions={extraBillOptions}
        invRows={invRows}
        ordRows={ordRows}
        saving={upsertRow.isPending}
        onSubmit={(values) => upsertRow.mutate({ values, rowId: editingRowId })}
      />

      {module.slug === "pf" && (
        <ProductionFlowBatchDialog
          open={pfBatchOpen}
          onOpenChange={setPfBatchOpen}
          tableName={table.name}
          tableId={table.id}
          columns={columns}
          optsByList={optsByList}
          pfRows={pfRows}
          invRows={invRows}
          pakkalRows={pakkalRows}
          extraBillOptions={extraBillOptions}
          saving={bulkInsertPfRows.isPending}
          onBatchSubmit={(batch) => bulkInsertPfRows.mutate(batch)}
        />
      )}

      {module.slug === "wp" && (
        <WeaverPayBatchDialog
          open={wpBatchOpen}
          onOpenChange={setWpBatchOpen}
          tableName={table.name}
          tableId={table.id}
          columns={columns}
          optsByList={optsByList}
          pfRows={pfRows}
          wpRows={rows.map((r) => ({ ...(r.values as Row), id: r.id }))}
          invRows={invRows}
          pakkalRows={pakkalRows}
          extraBillOptions={extraBillOptions}
          saving={bulkInsertWpRows.isPending}
          onBatchSubmit={(batch) => bulkInsertWpRows.mutate(batch)}
        />
      )}



      {module.slug === "pakkal" && (
        <PakkalSupplierBatchDialog
          open={pakkalSupplierBatchOpen}
          onOpenChange={setPakkalSupplierBatchOpen}
          tableName={table.name}
          tableId={table.id}
          columns={columns}
          optsByList={optsByList}
          pakkalRows={pakkalRows}
          saving={bulkInsertPakkalSupplierRows.isPending}
          onBatchSubmit={(batch) => bulkInsertPakkalSupplierRows.mutate(batch)}
        />
      )}




      {module.slug === "dye" && (
        <InHouseDyingBulkDialog
          open={dyeBulkOpen || !!editingInHouseRow}
          onOpenChange={(o) => {
            if (!o) {
              setDyeBulkOpen(false);
              setEditingInHouseRow(null);
            } else {
              setDyeBulkOpen(true);
            }
          }}
          mode={editingInHouseRow ? "edit" : "add"}
          editingRow={editingInHouseRow}
          tableName={table.name}
          tableId={table.id}
          processOptions={optsByList["d1111111-0000-4000-8000-000000000011"] ?? []}
          colourOptions={optsByList["3e9778f1-a658-49c4-930d-74024c1e7d53"] ?? []}
          personOptions={optsByList["b1111111-0000-4000-8000-000000000001"] ?? []}
          remarksOptions={optsByList["a1b2c3d4-0001-4000-8000-000000000001"] ?? []}
          onSaved={() => {
            onChanged();
            qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
            qc.invalidateQueries({ queryKey: ["widget_rows"] });
            qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
          }}
        />
      )}

      {module.slug === "dye" && (
        <OutsourceBulkDialog
          open={outsourceBulkOpen || !!editingOutsourceRow}
          onOpenChange={(o) => {
            if (!o) {
              setOutsourceBulkOpen(false);
              setEditingOutsourceRow(null);
            } else {
              setOutsourceBulkOpen(true);
            }
          }}
          mode={editingOutsourceRow ? "edit" : "add"}
          editingRow={editingOutsourceRow}
          tableName={table.name}
          tableId={table.id}
          colourOptions={optsByList["3e9778f1-a658-49c4-930d-74024c1e7d53"] ?? []}
          personOptions={optsByList["b1111111-0000-4000-8000-000000000001"] ?? []}
          onSaved={() => {
            onChanged();
            qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
            qc.invalidateQueries({ queryKey: ["widget_rows"] });
            qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
          }}
        />
      )}

      {module.slug === "size" && (
        <InHouseSizingBulkDialog
          open={sizeBulkOpen || !!editingSizeInHouseRow}
          onOpenChange={(o) => {
            if (!o) {
              setSizeBulkOpen(false);
              setEditingSizeInHouseRow(null);
            } else {
              setSizeBulkOpen(true);
            }
          }}
          mode={editingSizeInHouseRow ? "edit" : "add"}
          editingRow={editingSizeInHouseRow}
          tableName={table.name}
          tableId={table.id}
          colourOptions={optsByList["3e9778f1-a658-49c4-930d-74024c1e7d53"] ?? []}
          processOptions={optsByList["d1111111-0000-4000-8000-000000000011"] ?? []}
          personOptions={optsByList["b1111111-0000-4000-8000-000000000001"] ?? []}
          remarksOptions={optsByList["a1b2c3d4-0002-4000-8000-000000000002"] ?? []}
          onSaved={() => {
            onChanged();
            qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
            qc.invalidateQueries({ queryKey: ["widget_rows"] });
            qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
          }}
        />
      )}

      {module.slug === "size" && (
        <OutsourceSizingBulkDialog
          open={sizeOutsourceBulkOpen || !!editingSizeOutsourceRow}
          onOpenChange={(o) => {
            if (!o) {
              setSizeOutsourceBulkOpen(false);
              setEditingSizeOutsourceRow(null);
            } else {
              setSizeOutsourceBulkOpen(true);
            }
          }}
          mode={editingSizeOutsourceRow ? "edit" : "add"}
          editingRow={editingSizeOutsourceRow}
          tableName={table.name}
          tableId={table.id}
          colourOptions={optsByList["3e9778f1-a658-49c4-930d-74024c1e7d53"] ?? []}
          outsourceNameOptions={optsByList["b1111111-0000-4000-8000-000000000002"] ?? []}
          remarksOptions={optsByList["a1b2c3d4-0002-4000-8000-000000000002"] ?? []}
          onSaved={() => {
            onChanged();
            qc.invalidateQueries({ queryKey: ["data_rows", table.id] });
            qc.invalidateQueries({ queryKey: ["widget_rows"] });
            qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
          }}
        />
      )}

      <ExportShareDialog
        open={shareState.open}
        onOpenChange={(o) => setShareState((s) => ({ ...s, open: o }))}
        filename={shareState.filename}
        summaryText={shareState.text}
      />

      <IssueRowDialog
        open={!!issueRow}
        onOpenChange={(o) => { if (!o) setIssueRow(null); }}
        rowSummary={issueRow?.summary}
        saving={issueMutation.isPending}
        onConfirm={(millId) => {
          if (issueRow) issueMutation.mutate({ rowId: issueRow.id, millId });
        }}
      />


      {module.slug === "dye" && <InHouseDailyLedger tableId={table.id} />}

    </div>
  );
}

function TablePagination({
  page, pageCount, pageSize, total, onPageChange, onPageSizeChange,
}: {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (s: number) => void;
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  // Build a compact page window: 1 … p-1 p p+1 … last
  const pages: (number | "…")[] = [];
  const push = (v: number | "…") => {
    if (v === "…" || pages[pages.length - 1] !== v) pages.push(v);
  };
  const add = (n: number) => {
    if (n >= 1 && n <= pageCount) push(n);
  };
  add(1);
  if (page - 1 > 2) push("…");
  add(page - 1);
  add(page);
  add(page + 1);
  if (page + 1 < pageCount - 1) push("…");
  add(pageCount);

  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border px-4 py-2 text-xs">
      <label className="flex items-center gap-1.5 text-muted-foreground">
        <span>Rows per page</span>
        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
          className="rounded-md border border-border bg-background px-1.5 py-0.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
        >
          {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <span className="text-muted-foreground">{start}–{end} of {total}</span>
      <div className="inline-flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex h-7 items-center gap-0.5 rounded-md border border-border bg-background px-1.5 text-[11px] font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className="px-1 text-muted-foreground">…</span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              className={`h-7 min-w-7 rounded-md border px-2 text-[11px] font-medium ${
                p === page
                  ? "border-[#0f1b3d] bg-[#0f1b3d] text-white"
                  : "border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex h-7 items-center gap-0.5 rounded-md border border-border bg-background px-1.5 text-[11px] font-medium text-foreground hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

function RowActionsMenu({

  onEdit,
  onDelete,
  onExportPdf,
  onIssue,
  canEdit = true,
}: {
  onEdit: () => void;
  onDelete: () => void;
  onExportPdf?: () => void;
  onIssue?: () => void;
  canEdit?: boolean;
}) {
  // If user has no edit permission and there are no other actions, hide entirely.
  if (!canEdit && !onIssue && !onExportPdf) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Row actions"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {canEdit && (
          <DropdownMenuItem onClick={onEdit} className="cursor-pointer">
            <Pencil className="mr-2 h-3.5 w-3.5" /> Edit
          </DropdownMenuItem>
        )}
        {onIssue && (
          <DropdownMenuItem onClick={onIssue} className="cursor-pointer">
            <Send className="mr-2 h-3.5 w-3.5" /> Issue
          </DropdownMenuItem>
        )}
        {onExportPdf && (
          <DropdownMenuItem onClick={onExportPdf} className="cursor-pointer">
            <FileDown className="mr-2 h-3.5 w-3.5" /> Export PDF
          </DropdownMenuItem>
        )}
        {canEdit && (
          <DropdownMenuItem
            onClick={onDelete}
            className="cursor-pointer text-destructive focus:text-destructive"
          >
            <Trash2 className="mr-2 h-3.5 w-3.5" /> Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RowView({
  row, rawValues, columns, moduleSlug, tableId, index, onEdit, onDelete, onExportPdf, onIssue, canEdit = true,
}: {
  row: { id: string; values: Row };
  rawValues: Row;
  columns: Column[];
  moduleSlug: string;
  tableId: string;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
  onExportPdf?: () => void;
  onIssue?: () => void;
  canEdit?: boolean;
}) {
  const isSize = moduleSlug === "size";
  const isDye = moduleSlug === "dye";
  const isOutSourced = isSize
    ? rawValues?.["source"] === "Out-Source"
    : rawValues?.["out_type"] === "Out-Source";
  const lockedKeys = isSize
    ? new Set(["sizing1", "sizing2", "sizing3", "person"])
    : new Set(["day1", "day2", "day3", "person"]);
  // For size, Out-Source hides in-house workflow fields (still show finished + outsource_name/amount)
  const sizeOutHide = new Set(["sizing1", "sizing2", "sizing3", "person"]);
  // For size, In-House hides outsource-only fields
  const sizeInHouseHide = new Set(["outsource_name", "outsource_amount"]);
  // For dye when In-House, outsource fields are N/A
  const dyeInHouseHide = new Set(["outsource_name", "outsource_amount"]);


  return (
    <tr>
      <td className="erp-sticky-l">{index + 1}</td>
      {columns.map((c) => {
        // (size group column removed — render individual size/colour/description columns)


        // Colour allocation cell (production flow)
        if (c.data_type === "color_alloc") {
          const allocs = Array.isArray(row.values?.[c.key]) ? (row.values![c.key] as Array<{ colour: string; kali: number | null }>) : [];
          if (allocs.length === 0) {
            return <td key={c.id}><span className="text-muted-foreground/40">—</span></td>;
          }
          return (
            <td key={c.id}>
              <div className="flex flex-wrap gap-1">
                {allocs.map((a, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                    {a.colour || "?"}<span className="text-[#3b6fa0]">·</span>{a.kali ?? 0}
                  </span>
                ))}
              </div>
            </td>
          );
        }

        // Pakkal details cell (production flow)
        if (c.data_type === "pakkal_details") {
          const rows = Array.isArray(row.values?.[c.key]) ? (row.values![c.key] as Array<{ yarn: string; meter: number | null }>) : [];
          if (rows.length === 0) {
            return <td key={c.id}><span className="text-muted-foreground/40">—</span></td>;
          }
          return (
            <td key={c.id}>
              <div className="flex flex-wrap gap-1">
                {rows.map((r, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                    {r.yarn || "?"}<span className="text-primary">·</span>{r.meter ?? 0}m
                  </span>
                ))}
              </div>
            </td>
          );
        }

        // Orders items cell — list of {design, qty, rate}
        if (c.data_type === "ord_items") {
          const items = Array.isArray(row.values?.[c.key]) ? (row.values![c.key] as Array<{ design: string; qty: number | null; rate: number | null }>) : [];
          if (items.length === 0) {
            return <td key={c.id}><span className="text-muted-foreground/40">—</span></td>;
          }
          return (
            <td key={c.id}>
              <div className="flex flex-wrap gap-1">
                {items.map((it, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                    {it.design || "?"}<span className="text-[#3b6fa0]">·</span>{it.qty ?? 0}<span className="text-muted-foreground">@</span>₹{it.rate ?? 0}
                  </span>
                ))}
              </div>
            </td>
          );
        }

        if (c.data_type === "disp_items") {
          const items = Array.isArray(row.values?.[c.key]) ? (row.values![c.key] as Array<{ design: string; color: string; qty: number | null }>) : [];
          if (items.length === 0) {
            return <td key={c.id}><span className="text-muted-foreground/40">—</span></td>;
          }
          return (
            <td key={c.id}>
              <div className="flex flex-wrap gap-1">
                {items.map((it, i) => (
                  <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                    {it.design || "?"}<span className="text-[#3b6fa0]">·</span>{it.color || "?"}<span className="text-muted-foreground">×</span>{it.qty ?? 0}
                  </span>
                ))}
              </div>
            </td>
          );
        }




        const display = row.values?.[c.key];

        if (c.data_type === "formula") {
          const n = typeof display === "number" ? display : Number(display);
          const cls = Number.isFinite(n) && n < 0 ? "erp-neg" : "erp-auto";
          return <td key={c.id} className={cls}>{formatValue(display as number | string)}</td>;
        }

        if (isOutSourced && (isSize ? sizeOutHide.has(c.key) : lockedKeys.has(c.key))) {
          return (
            <td key={c.id} className="text-center text-muted-foreground/60" title="Not applicable for Out-Source rows">—</td>
          );
        }
        if (isDye && !isOutSourced && dyeInHouseHide.has(c.key)) {
          return (
            <td key={c.id} className="text-center text-muted-foreground/60" title="Not applicable for In-House rows">—</td>
          );
        }
        if (isSize && !isOutSourced && sizeInHouseHide.has(c.key)) {
          return (
            <td key={c.id} className="text-center text-muted-foreground/60" title="Not applicable for In-House rows">—</td>
          );
        }

        // Wage-style amount cells (dye day1-3, size sizing1/sizing2) — value + timestamp
        const isAmountCell =
          (isDye && (c.key === "day1" || c.key === "day2" || c.key === "day3")) ||
          (isSize && (c.key === "sizing1" || c.key === "sizing2" || c.key === "sizing3"));

        if (isAmountCell) {
          const ts = row.values?.[`${c.key}_at`];
          const empty = display === null || display === undefined || display === "";
          // Dye day wages: inline editable with sequence + ≤60 validation
          if (isDye && (c.key === "day1" || c.key === "day2" || c.key === "day3") && !isOutSourced) {
            return (
              <td key={c.id}>
                <DayWageCell
                  rowId={row.id}
                  rowValues={rawValues}
                  fieldKey={c.key as "day1" | "day2" | "day3"}
                  value={display as number | string | null | undefined}
                  ts={ts as string | null | undefined}
                />
              </td>
            );
          }
          // Sizing amounts: inline editable with sequence guards
          if (isSize && (c.key === "sizing1" || c.key === "sizing2" || c.key === "sizing3") && !isOutSourced) {
            return (
              <td key={c.id}>
                <SizingAmountCell
                  rowId={row.id}
                  rowValues={rawValues}
                  fieldKey={c.key as "sizing1" | "sizing2" | "sizing3"}
                  value={display as number | string | null | undefined}
                  ts={ts as string | null | undefined}
                />
              </td>
            );
          }
          return (
            <td key={c.id}>
              <div className="flex flex-col leading-tight">
                <span className={empty ? "text-muted-foreground/40" : "font-medium text-foreground"}>
                  {empty ? "—" : `₹${display}`}
                </span>
                {ts ? <span className="text-[9px] text-muted-foreground">{String(ts)}</span> : null}
              </div>
            </td>
          );
        }

        if (c.data_type === "checkbox") {
          const tsKey =
            c.key === "sizing1" ? "sizing1_at"
            : c.key === "sizing2" ? "sizing2_at"
            : c.key === "sizing3" ? "sizing3_at"
            : c.key === "finished" ? "finished_at"
            : c.key === "start_date" ? "start_date_at"
            : c.key === "end_date" ? "end_date_at"
            : null;

          const ts = tsKey ? row.values?.[tsKey] : null;
          return (
            <td key={c.id} className="text-center">
              <div className="flex flex-col items-center leading-tight">
                <span className={display ? "text-emerald-600" : "text-muted-foreground/40"}>
                  {display ? "✓" : "—"}
                </span>
                {ts ? <span className="text-[9px] text-muted-foreground">{String(ts)}</span> : null}
              </div>
            </td>
          );
        }


        const text =
          display === null || display === undefined || display === ""
            ? <span className="text-muted-foreground/40">—</span>
            : String(display);
        return <td key={c.id}>{text}</td>;
      })}
      <td className="erp-sticky-r text-right">
        <div className="inline-flex items-center gap-1">
          {/* StageArrows removed: workflow is now WIP/Finished only */}
          <RowActionsMenu onEdit={onEdit} onDelete={onDelete} onExportPdf={onExportPdf} onIssue={onIssue} canEdit={canEdit} />
        </div>
      </td>
    </tr>
  );
}

function RowCardView({
  row, columns, moduleSlug, tableId, index, onEdit, onDelete, onExportPdf, onIssue, canEdit = true,
}: {
  row: { id: string; values: Row };
  columns: Column[];
  moduleSlug: string;
  tableId: string;
  index: number;
  onEdit: () => void;
  onDelete: () => void;
  onExportPdf?: () => void;
  onIssue?: () => void;
  canEdit?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const isSize = moduleSlug === "size";
  const isDye = moduleSlug === "dye";
  const isOutSourced = isSize
    ? row.values?.["source"] === "Out-Source"
    : row.values?.["out_type"] === "Out-Source";
  const sizeOutHide = new Set(["sizing1", "sizing2", "sizing3", "person"]);
  const sizeInHouseHide = new Set(["outsource_name", "outsource_amount"]);
  const dyeLocked = new Set(["day1", "day2", "day3", "person"]);
  const dyeInHouseHide = new Set(["outsource_name", "outsource_amount"]);
  const visible = columns.filter((c) => c.key !== "sno");

  const v = row.values ?? {};
  const pick = (...keys: string[]) =>
    keys
      .map((k) => v[k])
      .filter((x) => x !== null && x !== undefined && x !== "")
      .map((x) => String(x));
  let summaryParts: string[] = [];
  switch (moduleSlug) {
    case "yarn":
      summaryParts = pick("yarn_category", "colour");
      break;
    case "dye":
      summaryParts = pick("size", "colour", "description");
      break;
    case "size":
      summaryParts = pick("colour", "qty");
      break;

    case "pf":
      summaryParts = pick("design", "order_no", "weaver");
      break;
    case "inv":
      summaryParts = pick("design", "colour");
      break;
    case "wp":
      summaryParts = pick("weaver", "amount");
      break;
    default: {
      const firstCol = visible.find((c) => {
        const val = v[c.key];
        return val !== null && val !== undefined && val !== "";
      });
      if (firstCol) summaryParts = [String(v[firstCol.key])];
    }
  }
  const summary = summaryParts.slice(0, 3).join(" · ") || "—";

  return (
    <div className="erp-card">
      <div className="erp-card-head">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="idx shrink-0">#{index + 1}</span>
          {isOutSourced && (
            <span className="erp-pill shrink-0" style={{ background: "var(--amber-bg)", color: "var(--ink)" }}>
              Out-Source
            </span>
          )}
          <span className="truncate text-[12px] font-medium text-foreground">{summary}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={() => setOpen((o) => !o)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-semibold text-foreground transition-colors hover:bg-muted active:scale-[0.97]"
            aria-expanded={open}
          >
            {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            {open ? "Close" : "View"}
          </button>
          {/* StageArrows removed: workflow is now WIP/Finished only */}
          <RowActionsMenu onEdit={onEdit} onDelete={onDelete} onExportPdf={onExportPdf} onIssue={onIssue} canEdit={canEdit} />
        </div>
      </div>

      {open && visible.map((c) => {
        // (size group card field removed)


        if (c.data_type === "color_alloc") {
          const allocs = Array.isArray(row.values?.[c.key]) ? (row.values![c.key] as Array<{ colour: string; kali: number | null }>) : [];
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}</label>
              <div className="erp-card-readonly">
                {allocs.length === 0 ? "—" : (
                  <div className="flex flex-wrap gap-1">
                    {allocs.map((a, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                        {a.colour || "?"}<span className="text-[#3b6fa0]">·</span>{a.kali ?? 0}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        }

        if (c.data_type === "pakkal_details") {
          const rows = Array.isArray(row.values?.[c.key]) ? (row.values![c.key] as Array<{ yarn: string; meter: number | null }>) : [];
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}</label>
              <div className="erp-card-readonly">
                {rows.length === 0 ? "—" : (
                  <div className="flex flex-wrap gap-1">
                    {rows.map((r, i) => (
                      <span key={i} className="inline-flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                        {r.yarn || "?"}<span className="text-primary">·</span>{r.meter ?? 0}m
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        }


        const display = row.values?.[c.key];

        if (c.data_type === "formula") {
          const n = typeof display === "number" ? display : Number(display);
          const cls = Number.isFinite(n) && n < 0 ? "erp-neg" : "erp-auto";
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}{c.unit ? ` (${c.unit})` : ""}</label>
              <div className={`erp-card-readonly ${cls}`}>{formatValue(display as number | string)}</div>
            </div>
          );
        }

        if (isOutSourced && (isSize ? sizeOutHide.has(c.key) : dyeLocked.has(c.key))) {
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}</label>
              <div className="erp-card-readonly">Not applicable for Out-Source</div>
            </div>
          );
        }

        if (isDye && !isOutSourced && dyeInHouseHide.has(c.key)) {
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}</label>
              <div className="erp-card-readonly">Not applicable for In-House</div>
            </div>
          );
        }
        if (isSize && !isOutSourced && sizeInHouseHide.has(c.key)) {
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}</label>
              <div className="erp-card-readonly">Not applicable for In-House</div>
            </div>
          );
        }

        const isAmountCellM =
          (isDye && (c.key === "day1" || c.key === "day2" || c.key === "day3")) ||
          (isSize && (c.key === "sizing1" || c.key === "sizing2"));
        if (isAmountCellM) {
          const ts = row.values?.[`${c.key}_at`];
          const empty = display === null || display === undefined || display === "";
          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}{c.unit ? ` (${c.unit})` : ""}</label>
              <div className="erp-card-readonly">
                {empty ? "—" : `₹${display}`}
                {ts ? <span className="ml-2 text-[10px] text-muted-foreground">({String(ts)})</span> : null}
              </div>
            </div>
          );
        }

        if (c.data_type === "checkbox") {
          const tsKey =
            c.key === "sizing1" ? "sizing1_at"
            : c.key === "sizing2" ? "sizing2_at"
            : c.key === "finished" ? "finished_at"
            : c.key === "start_date" ? "start_date_at"
            : c.key === "end_date" ? "end_date_at"
            : null;
          const ts = tsKey ? row.values?.[tsKey] : null;

          return (
            <div key={c.id} className="erp-card-field">
              <label>{c.label}</label>
              <div className="erp-card-readonly">
                {display ? "Yes" : "No"}
                {ts ? <span className="ml-2 text-[10px] text-muted-foreground">({String(ts)})</span> : null}
              </div>
            </div>
          );
        }

        const text =
          display === null || display === undefined || display === "" ? "—" : String(display);
        return (
          <div key={c.id} className="erp-card-field">
            <label>{c.label}{c.unit ? ` (${c.unit})` : ""}</label>
            <div className="erp-card-readonly">{text}</div>
          </div>
        );
      })}

    </div>
  );
}

function fmtNowLocal() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function DayWageCell({
  rowId,
  rowValues,
  fieldKey,
  value,
  ts,
}: {
  rowId: string;
  rowValues: Row;
  fieldKey: "day1" | "day2" | "day3";
  value: number | string | null | undefined;
  ts: string | null | undefined;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draftVal, setDraftVal] = useState<string>(
    value === null || value === undefined || value === "" ? "" : String(value),
  );
  const [saving, setSaving] = useState(false);

  const empty = value === null || value === undefined || value === "";

  function openEdit() {
    // Sequence validation
    const num = (v: unknown) => {
      const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
      return Number.isFinite(n) ? n : 0;
    };
    if (fieldKey === "day2" && num(rowValues?.day1) <= 0) {
      toast.warning("Enter 1st Day wage first");
      return;
    }
    if (fieldKey === "day3" && num(rowValues?.day2) <= 0) {
      toast.warning("Enter 2nd Day wage first");
      return;
    }
    setDraftVal(empty ? "" : String(value));
    setEditing(true);
  }

  async function commit() {
    const trimmed = draftVal.trim();
    const prev = empty ? "" : String(value);
    if (trimmed === prev) {
      setEditing(false);
      return;
    }
    let newVal: number | null = null;
    if (trimmed !== "") {
      const n = parseFloat(trimmed);
      if (!Number.isFinite(n) || n < 0) {
        toast.error("Enter a valid amount");
        setEditing(false);
        setDraftVal(prev);
        return;
      }
      if (n > 60) {
        toast.error("Max ₹60 per day allowed");
        setDraftVal(prev);
        return;
      }
      newVal = n;
    }
    setSaving(true);
    const nextValues: Row = { ...rowValues, [fieldKey]: newVal };
    nextValues[`${fieldKey}_at`] = newVal === null ? null : fmtNowLocal();
    const { error } = await supabase
      .from("data_rows")
      .update({ values: nextValues as never, updated_at: new Date().toISOString() })
      .eq("id", rowId);
    setSaving(false);
    setEditing(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["data_rows"] });
    qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
    qc.invalidateQueries({ queryKey: ["widget_rows"] });
  }

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        inputMode="decimal"
        min={0}
        max={60}
        step="0.01"
        disabled={saving}
        value={draftVal}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "") { setDraftVal(""); return; }
          const n = parseFloat(v);
          if (Number.isFinite(n) && n > 60) {
            toast.error("Max ₹60 per day allowed");
            return;
          }
          setDraftVal(v);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
          if (e.key === "Escape") { setEditing(false); setDraftVal(empty ? "" : String(value)); }
        }}
        style={{ fontFamily: '"Poppins", ui-sans-serif, system-ui, sans-serif' }}
        className="h-7 w-20 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={openEdit}
      title="Click to edit"
      className="flex w-full flex-col items-start rounded-sm px-1 py-0.5 text-left leading-tight transition-colors hover:bg-muted"
    >
      <span
        style={{ fontFamily: '"Poppins", ui-sans-serif, system-ui, sans-serif' }}
        className={empty ? "text-muted-foreground/50" : "font-medium text-foreground"}
      >
        {empty ? "+ Add" : `₹${value}`}
      </span>
      {ts ? <span className="text-[9px] text-muted-foreground">{String(ts)}</span> : null}
    </button>
  );
}

function SizingAmountCell({
  rowId,
  rowValues,
  fieldKey,
  value,
  ts,
}: {
  rowId: string;
  rowValues: Row;
  fieldKey: "sizing1" | "sizing2" | "sizing3";
  value: number | string | null | undefined;
  ts: string | null | undefined;
}) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draftVal, setDraftVal] = useState<string>(
    value === null || value === undefined || value === "" ? "" : String(value),
  );
  const [saving, setSaving] = useState(false);

  const empty = value === null || value === undefined || value === "";

  function openEdit() {
    const n = (v: unknown) => {
      const x = typeof v === "number" ? v : parseFloat(String(v ?? ""));
      return Number.isFinite(x) ? x : 0;
    };
    if (fieldKey === "sizing2" && n(rowValues?.sizing1) <= 0) {
      toast.warning("Enter 1st Sizing amount first");
      return;
    }
    if (fieldKey === "sizing3" && n(rowValues?.sizing2) <= 0) {
      toast.warning("Enter 2nd Sizing amount first");
      return;
    }
    setDraftVal(empty ? "" : String(value));
    setEditing(true);
  }

  async function commit() {
    const trimmed = draftVal.trim();
    const prev = empty ? "" : String(value);
    if (trimmed === prev) {
      setEditing(false);
      return;
    }
    let newVal: number | null = null;
    if (trimmed !== "") {
      const n = parseFloat(trimmed);
      if (!Number.isFinite(n) || n < 0) {
        toast.error("Enter a valid amount");
        setEditing(false);
        setDraftVal(prev);
        return;
      }
      newVal = n;
    }
    setSaving(true);
    const nextValues: Row = { ...rowValues, [fieldKey]: newVal };
    nextValues[`${fieldKey}_at`] = newVal === null ? null : fmtNowLocal();
    // Clearing a value cascades to dependent fields
    if (newVal === null) {
      if (fieldKey === "sizing1") {
        nextValues.sizing2 = null; nextValues.sizing2_at = null;
        nextValues.sizing3 = null; nextValues.sizing3_at = null;
        nextValues.finished = false; nextValues.finished_at = null;
      }
      if (fieldKey === "sizing2") {
        nextValues.sizing3 = null; nextValues.sizing3_at = null;
        nextValues.finished = false; nextValues.finished_at = null;
      }
    }
    const { error } = await supabase
      .from("data_rows")
      .update({ values: nextValues as never, updated_at: new Date().toISOString() })
      .eq("id", rowId);
    setSaving(false);
    setEditing(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["data_rows"] });
    qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
    qc.invalidateQueries({ queryKey: ["widget_rows"] });
  }

  if (editing) {
    return (
      <input
        autoFocus
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        disabled={saving}
        value={draftVal}
        onChange={(e) => setDraftVal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); }
          if (e.key === "Escape") { setEditing(false); setDraftVal(empty ? "" : String(value)); }
        }}
        style={{ fontFamily: '"Poppins", ui-sans-serif, system-ui, sans-serif' }}
        className="h-7 w-24 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
      />
    );
  }

  return (
    <button
      type="button"
      onClick={openEdit}
      title="Click to edit"
      className="flex w-full flex-col items-start rounded-sm px-1 py-0.5 text-left leading-tight transition-colors hover:bg-muted"
    >
      <span
        style={{ fontFamily: '"Poppins", ui-sans-serif, system-ui, sans-serif' }}
        className={empty ? "text-muted-foreground/50" : "font-medium text-foreground"}
      >
        {empty ? "+ Add" : `₹${value}`}
      </span>
      {ts ? <span className="text-[9px] text-muted-foreground">{String(ts)}</span> : null}
    </button>
  );
}



