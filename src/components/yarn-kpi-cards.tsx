import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Progress } from "@/components/ui/progress";

const MONTHLY_TARGET = 900;



type Row = Record<string, unknown>;
type Accent = "default" | "good" | "bad" | "warn";
type Stat = { label: string; value: string; accent?: Accent; sub?: string };

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}
function str(v: unknown): string {
  return v == null ? "" : String(v);
}
function inrCompact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e7) return `₹${(n / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `₹${(n / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${Math.round(n)}`;
}
function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
function kettu(n: number): string {
  return `${Math.round(n)} kettu`;
}

async function fetchModuleRows(moduleId: string): Promise<Row[]> {
  const { data: tbls } = await supabase.from("module_tables").select("id").eq("module_id", moduleId);
  const ids = (tbls ?? []).map((t) => t.id);
  if (ids.length === 0) return [];
  const { data: rows } = await supabase.from("data_rows").select("values").in("table_id", ids);
  return (rows ?? []).map((r) => (r.values as Row) ?? {});
}

function buildYarnStats(rows: Row[]): Stat[] {
  const inQ = rows.reduce((a, r) => a + num(r.in_qty), 0);
  const outQ = rows.reduce((a, r) => a + num(r.out_qty), 0);
  const bal = inQ - outQ;

  const inRows = rows
    .filter((r) => num(r.in_qty) > 0 && num(r.rate) > 0)
    .map((r) => ({ r, t: new Date(String(r.date ?? "")).getTime() }));
  const dated = inRows.filter((x) => Number.isFinite(x.t));
  const last = (dated.length ? dated.sort((a, b) => b.t - a.t)[0] : inRows[inRows.length - 1])?.r;

  const rates = rows.map((r) => num(r.rate)).filter((n) => Number.isFinite(n) && n > 0);
  const avg = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : 0;

  const stats: Stat[] = [
    { label: "Yarn In", value: kettu(inQ) },
    { label: "Issued", value: kettu(outQ) },
    { label: "Balance", value: kettu(bal), accent: bal < 0 ? "bad" : "good" },
  ];
  if (last) {
    const d = new Date(String(last.date ?? ""));
    const sub = Number.isFinite(d.getTime())
      ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}${last.mill ? ` · ${str(last.mill)}` : ""}`
      : str(last.mill) || undefined;
    stats.push({ label: "Last Purchase", value: inr(num(last.rate)), sub });
  } else {
    stats.push({ label: "Last Purchase", value: "—" });
  }
  stats.push({ label: "Avg Price", value: rates.length ? inrCompact(Math.round(avg)) : "—" });
  return stats;
}

const accentClass = (a?: Accent) =>
  a === "good"
    ? "text-emerald-600 dark:text-emerald-400"
    : a === "bad"
    ? "text-rose-600 dark:text-rose-400"
    : a === "warn"
    ? "text-amber-600 dark:text-amber-400"
    : "text-foreground";

export function YarnKpiCards({
  moduleId,
  startDate = "",
  endDate = "",
  searchQuery = "",
}: {
  moduleId: string;
  startDate?: string;
  endDate?: string;
  searchQuery?: string;
}) {
  const { data: rows = [] } = useQuery({
    queryKey: ["module-header-rows", moduleId],
    queryFn: () => fetchModuleRows(moduleId),
    enabled: !!moduleId,
  });

  const hasDateFilter = !!(startDate || endDate);
  const q = searchQuery.trim().toLowerCase();

  const availableRows = useMemo(
    () => rows.filter((r) => str(r.status) !== "Available in Boiling & Dyeing"),
    [rows],
  );

  const filteredRows = useMemo(() => {
    return availableRows.filter((r) => {
      if (startDate || endDate) {
        const d = String(r.date ?? "").slice(0, 10);
        if (!d) return false;
        if (startDate && d < startDate) return false;
        if (endDate && d > endDate) return false;
      }
      if (q) {
        const hay = Object.entries(r ?? {})
          .filter(([k]) => !k.endsWith("_at"))
          .map(([, v]) => {
            if (v === true) return "yes";
            if (v === false) return "";
            return v == null ? "" : String(v);
          })
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [availableRows, startDate, endDate, q]);

  const stats = useMemo(() => buildYarnStats(filteredRows), [filteredRows]);

  const { efficiency, effSub } = useMemo(() => {
    let total = 0;
    if (hasDateFilter) {
      for (const r of filteredRows) {
        if (str(r.out_type) !== "In-House") continue;
        total += num(r.out_qty);
      }
    } else {
      const now = new Date();
      const m = now.getMonth();
      const y = now.getFullYear();
      for (const r of availableRows) {
        if (str(r.out_type) !== "In-House") continue;
        const d = new Date(String(r.date ?? ""));
        if (!Number.isFinite(d.getTime())) continue;
        if (d.getMonth() !== m || d.getFullYear() !== y) continue;
        total += num(r.out_qty);
      }
    }
    const eff = Math.round((total / MONTHLY_TARGET) * 1000) / 10;
    const sub = hasDateFilter
      ? `${Math.round(total)} / ${MONTHLY_TARGET} kettu (filtered)`
      : `${Math.round(total)} / ${MONTHLY_TARGET} kettu this month`;
    return { efficiency: eff, effSub: sub };
  }, [filteredRows, availableRows, hasDateFilter]);

  const effAccent: Accent = efficiency >= 100 ? "good" : efficiency >= 60 ? "warn" : "bad";

  const kpiPalette = ["#2563eb", "#059669", "#d97706", "#dc2626", "#7c3aed", "#0891b2", "#db2777", "#65a30d"];
  const cardStyle = (color: string) => ({
    background: `linear-gradient(135deg, ${color} 0%, color-mix(in oklab, ${color} 70%, #0f1b3d) 100%)`,
  }) as React.CSSProperties;
  void accentClass; void effAccent;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {stats.map((s, i) => (
        <div
          key={s.label}
          className="rounded-xl p-4 shadow-sm text-white"
          style={cardStyle(kpiPalette[i % kpiPalette.length])}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
            {s.label}
          </div>
          <div className="font-display mt-1 text-2xl font-bold tracking-tight tabular-nums text-white">
            {s.value}
          </div>
          {s.sub && (
            <div className="mt-1 truncate text-[11px] text-white/75">{s.sub}</div>
          )}
        </div>
      ))}
      <div
        className="rounded-xl p-4 shadow-sm text-white"
        style={cardStyle(kpiPalette[stats.length % kpiPalette.length])}
      >
        <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">
          Monthly Efficiency
        </div>
        <div className="font-display mt-1 text-2xl font-bold tracking-tight tabular-nums text-white">
          {efficiency}%
        </div>
        <Progress value={Math.min(efficiency, 100)} className="mt-2 h-1.5 bg-white/25" />
        <div className="mt-1 truncate text-[11px] text-white/75">{effSub}</div>
      </div>
    </div>
  );
}
