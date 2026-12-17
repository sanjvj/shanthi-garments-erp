import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { evalKpiFormula, evalRowFormula, type Row } from "@/lib/formula";
import { groupAndAggregate, type Agg } from "@/lib/widgets";

type Widget = {
  id: string;
  module_id: string;
  type: string;
  title: string;
  config: Record<string, unknown>;
  size: number;
  sort_order: number;
  hidden: boolean;
};

type Kpi = { id: string; module_id: string; label: string; formula: string; unit: string | null; color: string | null };
type Column = {
  id: string;
  table_id: string;
  key: string;
  label: string;
  unit: string | null;
  data_type?: string;
  formula?: string | null;
  sort_order?: number;
};

const PIE_COLORS = ["#1e3a5f", "#3b6fa0", "#5b8bb8", "#83add0", "#0f1b3d", "#d97706", "#047857", "#b91c1c"];
const CHART_PRIMARY = "#1e3a5f";
const CHART_ACCENT = "#3b6fa0";

export function WidgetGrid({ moduleId }: { moduleId: string }) {
  const widgetsQ = useQuery({
    queryKey: ["widgets", moduleId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("widgets").select("*").eq("module_id", moduleId).eq("hidden", false).order("sort_order");
      if (error) throw error;
      return (data ?? []) as Widget[];
    },
  });

  const widgets = widgetsQ.data ?? [];
  const tableIds = useMemo(() => {
    const s = new Set<string>();
    for (const w of widgets) {
      const c = w.config as { table_id?: string };
      if (c?.table_id) s.add(c.table_id);
    }
    return [...s];
  }, [widgets]);
  const kpiIds = useMemo(() => {
    const s = new Set<string>();
    for (const w of widgets) {
      const c = w.config as { kpi_ids?: string[] };
      if (Array.isArray(c?.kpi_ids)) c.kpi_ids.forEach((id) => s.add(id));
    }
    return [...s];
  }, [widgets]);

  const kpisQ = useQuery({
    queryKey: ["widget_kpis", kpiIds.sort().join(",")],
    queryFn: async () => {
      if (kpiIds.length === 0) return [] as Kpi[];
      const { data, error } = await supabase.from("kpis").select("*").in("id", kpiIds);
      if (error) throw error;
      return (data ?? []) as Kpi[];
    },
    enabled: kpiIds.length > 0,
  });

  const rowsQ = useQuery({
    queryKey: ["widget_rows", tableIds.sort().join(",")],
    queryFn: async () => {
      if (tableIds.length === 0) return {} as Record<string, Row[]>;
      const { data, error } = await supabase
        .from("data_rows").select("table_id, values, sort_order, created_at")
        .in("table_id", tableIds).order("sort_order").order("created_at");
      if (error) throw error;
      const grouped: Record<string, Row[]> = {};
      for (const r of data ?? []) {
        (grouped[r.table_id] ??= []).push((r.values as Row) ?? {});
      }
      return grouped;
    },
    enabled: tableIds.length > 0,
  });

  // KPIs are computed against the rows of their own source module's tables.
  // Fetch tables for the set of unique kpi module_ids, then their rows.
  const kpiModuleIds = useMemo(() => [...new Set((kpisQ.data ?? []).map((k) => k.module_id))], [kpisQ.data]);
  const kpiTablesQ = useQuery({
    queryKey: ["widget_kpi_tables", kpiModuleIds.sort().join(",")],
    queryFn: async () => {
      if (kpiModuleIds.length === 0) return {} as Record<string, string[]>;
      const { data, error } = await supabase.from("module_tables").select("id, module_id").in("module_id", kpiModuleIds);
      if (error) throw error;
      const map: Record<string, string[]> = {};
      for (const t of data ?? []) (map[t.module_id] ??= []).push(t.id);
      return map;
    },
    enabled: kpiModuleIds.length > 0,
  });

  const allKpiTableIds = useMemo(
    () => [...new Set(Object.values(kpiTablesQ.data ?? {}).flat())],
    [kpiTablesQ.data],
  );
  const kpiRowsQ = useQuery({
    queryKey: ["widget_kpi_rows", allKpiTableIds.sort().join(",")],
    queryFn: async () => {
      if (allKpiTableIds.length === 0) return {} as Record<string, Row[]>;
      const { data, error } = await supabase
        .from("data_rows").select("table_id, values, sort_order, created_at").in("table_id", allKpiTableIds).order("sort_order").order("created_at");
      if (error) throw error;
      const grouped: Record<string, Row[]> = {};
      for (const r of data ?? []) (grouped[r.table_id] ??= []).push((r.values as Row) ?? {});
      return grouped;
    },
    enabled: allKpiTableIds.length > 0,
  });

  const columnsQ = useQuery({
    queryKey: ["widget_cols", tableIds.sort().join(",")],
    queryFn: async () => {
      if (tableIds.length === 0) return [] as Column[];
      const { data, error } = await supabase
        .from("columns")
        .select("id, table_id, key, label, unit, data_type, formula, sort_order")
        .in("table_id", tableIds);
      if (error) throw error;
      return (data ?? []) as Column[];
    },
    enabled: tableIds.length > 0,
  });

  const kpiColumnsQ = useQuery({
    queryKey: ["widget_kpi_cols", allKpiTableIds.sort().join(",")],
    queryFn: async () => {
      if (allKpiTableIds.length === 0) return [] as Column[];
      const { data, error } = await supabase
        .from("columns")
        .select("id, table_id, key, label, unit, data_type, formula, sort_order")
        .in("table_id", allKpiTableIds)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as Column[];
    },
    enabled: allKpiTableIds.length > 0,
  });

  const computedKpiRowsByTable = useMemo(() => {
    const colsByTable: Record<string, Column[]> = {};
    for (const col of kpiColumnsQ.data ?? []) {
      (colsByTable[col.table_id] ??= []).push(col);
    }

    const out: Record<string, Row[]> = {};
    for (const [tableId, rawRows] of Object.entries(kpiRowsQ.data ?? {})) {
      const tableCols = colsByTable[tableId] ?? [];
      const baseRows = rawRows.map((row) => ({ ...row }));
      out[tableId] = baseRows.map((row, idx) => {
        const next: Row = { ...row };
        for (const col of tableCols) {
          if (col.data_type === "formula" && col.formula) {
            next[col.key] = evalRowFormula(col.formula, next, idx, baseRows);
          }
        }
        return next;
      });
    }
    return out;
  }, [kpiColumnsQ.data, kpiRowsQ.data]);

  if (widgets.length === 0) {
    return (
      <div className="erp-panel flex flex-col items-center justify-center gap-2 py-10 text-center">
        <div className="text-sm font-medium text-foreground">No widgets configured</div>
        <div className="text-xs text-muted-foreground">Add widgets from the Schema admin panel.</div>
      </div>
    );
  }

  function rowsForKpi(k: Kpi): Row[] {
    const tIds = (kpiTablesQ.data ?? {})[k.module_id] ?? [];
    const all: Row[] = [];
    for (const id of tIds) all.push(...(computedKpiRowsByTable[id] ?? []));
    return all;
  }

  return (
    <div className="grid grid-cols-12 gap-3 auto-rows-[minmax(96px,auto)]">
      {widgets.map((w) => {
        const isKpi = w.type === "kpi" || w.type === "kpi_group";
        // Map size → 12-col grid spans (mobile stacks)
        const colSpan =
          w.size >= 4 ? "col-span-12" :
          w.size === 3 ? "col-span-12 lg:col-span-8" :
          w.size === 2 ? "col-span-12 md:col-span-6" :
          "col-span-12 sm:col-span-6 md:col-span-4 lg:col-span-3";
        const rowSpan = !isKpi && w.size >= 3 ? "row-span-2" : "";
        const panelClass = isKpi ? "" : "erp-panel overflow-hidden flex flex-col";
        return (
          <div key={w.id} className={`${colSpan} ${rowSpan} ${panelClass}`}>
            {!isKpi && w.title && (
              <div className="erp-panel-header">
                <div className="erp-panel-title">{w.title}</div>
              </div>
            )}
            <div className={isKpi ? "" : "erp-panel-body flex-1"}>
              <WidgetBody widget={w} kpis={kpisQ.data ?? []} rowsByTable={rowsQ.data ?? {}} columns={columnsQ.data ?? []} rowsForKpi={rowsForKpi} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function WidgetBody({
  widget, kpis, rowsByTable, columns, rowsForKpi,
}: {
  widget: Widget;
  kpis: Kpi[];
  rowsByTable: Record<string, Row[]>;
  columns: Column[];
  rowsForKpi: (k: Kpi) => Row[];
}) {
  const cfg = widget.config as Record<string, unknown>;

  if (widget.type === "kpi" || widget.type === "kpi_group") {
    const ids = (cfg.kpi_ids as string[]) ?? [];
    const selected = ids.map((id) => kpis.find((k) => k.id === id)).filter(Boolean) as Kpi[];
    const isGroup = selected.length > 1;
    return (
      <div className={isGroup ? "grid grid-cols-2 gap-2 h-full" : "h-full"}>
        {selected.map((k, ki) => {
          const val = evalKpiFormula(k.formula, rowsForKpi(k));
          const kpiPalette = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
          const accent = k.color || kpiPalette[ki % kpiPalette.length];
          const gradient = `linear-gradient(135deg, ${accent} 0%, color-mix(in oklab, ${accent} 70%, #0f1b3d) 100%)`;
          return (
            <div key={k.id} className="erp-kpi erp-kpi--color" style={{ background: gradient, ["--kpi-accent" as string]: accent }}>

              <div className="lbl">{k.label}</div>
              <div className="val">{typeof val === "number" ? (Number.isInteger(val) ? val : val.toFixed(2)) : val || "—"}</div>
              {k.unit && <div className="unit">{k.unit}</div>}
            </div>
          );
        })}
        {selected.length === 0 && <p className="text-xs text-muted-foreground">No KPIs selected.</p>}
      </div>
    );
  }

  if (widget.type === "bar" || widget.type === "line") {
    const tableId = cfg.table_id as string;
    const x = cfg.x_column as string;
    const y = cfg.y_column as string;
    const agg = (cfg.agg as Agg) ?? "SUM";
    const limit = cfg.limit as number | undefined;
    const data = groupAndAggregate(rowsByTable[tableId] ?? [], x, y, agg, limit);
    if (data.length === 0) return <p className="text-xs text-muted-foreground">No data.</p>;
    const yLabel = columns.find((c) => c.table_id === tableId && c.key === y)?.label ?? y;
    return (
      <div style={{ width: "100%", height: 220 }}>
        <ResponsiveContainer>
          {widget.type === "bar" ? (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="x" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="y" fill={CHART_PRIMARY} name={yLabel} />
            </BarChart>
          ) : (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="x" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="y" stroke={CHART_ACCENT} strokeWidth={2} name={yLabel} />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    );
  }

  if (widget.type === "pie") {
    const tableId = cfg.table_id as string;
    const labelCol = cfg.label_column as string;
    const valueCol = cfg.value_column as string;
    const agg = (cfg.agg as Agg) ?? "SUM";
    const limit = cfg.limit as number | undefined;
    const data = groupAndAggregate(rowsByTable[tableId] ?? [], labelCol, valueCol, agg, limit);
    if (data.length === 0) return <p className="text-xs text-muted-foreground">No data.</p>;
    return (
      <div style={{ width: "100%", height: 240 }}>
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="y" nameKey="x" outerRadius={80} label={{ fontSize: 10 }}>
              {data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
            </Pie>
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 10 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (widget.type === "table") {
    const tableId = cfg.table_id as string;
    const keys = (cfg.columns as string[]) ?? [];
    const limit = (cfg.limit as number) ?? 5;
    const rows = (rowsByTable[tableId] ?? []).slice(-limit);
    const cols = keys.map((k) => columns.find((c) => c.table_id === tableId && c.key === k)).filter(Boolean) as Column[];
    if (rows.length === 0) return <p className="text-xs text-muted-foreground">No data.</p>;
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-muted-foreground">
            <tr>{cols.map((c) => <th key={c.id} className="p-1 text-left">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                {cols.map((c) => <td key={c.id} className="p-1">{r[c.key] != null ? String(r[c.key]) : "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return <p className="text-xs text-muted-foreground">Unknown widget type.</p>;
}
