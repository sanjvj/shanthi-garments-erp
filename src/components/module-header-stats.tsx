import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";

type Row = Record<string, unknown>;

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
function kg(n: number): string {
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}T`;
  return `${Math.round(n)} kg`;
}
function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

async function fetchModuleRows(moduleId: string): Promise<Row[]> {
  const { data: tbls } = await supabase.from("module_tables").select("id").eq("module_id", moduleId);
  const ids = (tbls ?? []).map((t) => t.id);
  if (ids.length === 0) return [];
  const { data: rows } = await supabase.from("data_rows").select("values").in("table_id", ids);
  return (rows ?? []).map((r) => (r.values as Row) ?? {});
}

type Stat = { label: string; value: string; accent?: "default" | "good" | "bad" | "warn"; sub?: string };

function kettu(n: number): string {
  return `${Math.round(n)} kettu`;
}


function buildStats(slug: string, rows: Row[]): Stat[] {
  switch (slug) {
    case "yarn": {
      const inQ = rows.reduce((a, r) => a + num(r.in_qty), 0);
      const outQ = rows.reduce((a, r) => a + num(r.out_qty), 0);
      const bal = inQ - outQ;

      // Last purchase: most recent dated row with valid in_qty AND rate
      const inRows = rows
        .filter((r) => num(r.in_qty) > 0 && num(r.rate) > 0)
        .map((r) => ({ r, t: new Date(String(r.date ?? "")).getTime() }));
      const dated = inRows.filter((x) => Number.isFinite(x.t));
      const last = (dated.length ? dated.sort((a, b) => b.t - a.t)[0] : inRows[inRows.length - 1])?.r;

      // Avg rate ignoring blank/zero/invalid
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

    case "dye": {
      const isFinished = (r: Row) => {
        if (str(r.status) === "Finished") return true;
        const qty = num(r.qty);
        const fin = num(r.finished);
        return qty > 0 && fin >= qty;
      };
      const isBoiling = (r: Row) => str(r.main_category) === "Boiling";
      // Active = in-progress dyeing rows (exclude boiling rows from this count)
      const active = rows.filter((r) => !isBoiling(r) && !isFinished(r)).length;
      const done = rows.filter((r) => !isBoiling(r) && isFinished(r)).length;
      const matched = rows.filter((r) => str(r.remarks) === "Match").length;
      const remarked = rows.filter((r) => !!r.remarks).length;
      const pct = remarked > 0 ? Math.round((matched / remarked) * 100) : 0;
      return [
        { label: "Active", value: String(active), accent: "warn" },
        { label: "Completed", value: String(done), accent: "good" },
        { label: "Match Rate", value: `${pct}%`, accent: pct >= 70 ? "good" : "warn" },
      ];
    }
    case "size": {
      const active = rows.filter((r) => (r.sizing1 || r.sizing2) && !r.finished).length;
      const done = rows.filter((r) => !!r.finished).length;
      const strong = rows.filter((r) => str(r.remarks) === "Strong").length;
      const remarked = rows.filter((r) => !!r.remarks).length;
      const pct = remarked > 0 ? Math.round((strong / remarked) * 100) : 0;
      return [
        { label: "Active", value: String(active), accent: "warn" },
        { label: "Finished", value: String(done), accent: "good" },
        { label: "Strength", value: `${pct}%`, accent: pct >= 70 ? "good" : "warn" },
      ];
    }
    case "pf": {
      const orders = rows.length;
      const completed = rows.filter((r) => num(r.progress) >= 100 || str(r.status).toLowerCase() === "completed").length;
      const active = orders - completed;
      const avg = orders > 0 ? Math.round(rows.reduce((a, r) => a + num(r.progress), 0) / orders) : 0;
      return [
        { label: "Active", value: String(active), accent: "warn" },
        { label: "Completed", value: String(completed), accent: "good" },
        { label: "Avg Progress", value: `${avg}%` },
      ];
    }
    case "inv": {
      const inQ = rows.reduce((a, r) => a + num(r.in_qty), 0);
      const outQ = rows.reduce((a, r) => a + num(r.out_qty), 0);
      const net = inQ - outQ;
      const designs = new Set(rows.map((r) => str(r.design)).filter(Boolean)).size;
      return [
        { label: "Designs", value: String(designs) },
        { label: "Stock In", value: String(Math.round(inQ)) },
        { label: "Net Stock", value: String(Math.round(net)), accent: net <= 0 ? "bad" : "good" },
      ];
    }
    case "wp": {
      const due = rows.reduce((a, r) => a + num(r.amount), 0);
      const paid = rows.reduce((a, r) => a + num(r.paid), 0);
      const adv = rows.reduce((a, r) => a + num(r.advance), 0);
      const out = due - paid - adv;
      return [
        { label: "Total Due", value: inrCompact(due) },
        { label: "Paid", value: inrCompact(paid), accent: "good" },
        { label: "Outstanding", value: inrCompact(out), accent: out > 0 ? "bad" : "good" },
      ];
    }
    default:
      return [
        { label: "Entries", value: String(rows.length) },
      ];
  }
}

export function ModuleHeaderStats({ moduleId, slug }: { moduleId: string; slug: string }) {
  const { data: rows = [] } = useQuery({
    queryKey: ["module-header-rows", moduleId],
    queryFn: () => fetchModuleRows(moduleId),
    enabled: !!moduleId && slug !== "pipe" && slug !== "dash",
  });

  const stats = useMemo(() => buildStats(slug, rows), [slug, rows]);

  if (slug === "pipe" || slug === "dash") {
    return (
      <div className="flex items-center gap-6 rounded-xl border border-white/10 bg-white/5 px-5 py-3 backdrop-blur-sm">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb8d4]">View</div>
          <div className="font-display text-xl font-bold tracking-tight text-white">
            {slug === "pipe" ? "Pipeline" : "Overview"}
          </div>
        </div>
        <div className="h-8 w-px bg-white/15" />
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb8d4]">Status</div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            Live
          </div>
        </div>
      </div>
    );
  }

  const color = (a?: Stat["accent"]) =>
    a === "good" ? "text-emerald-300" : a === "bad" ? "text-rose-300" : a === "warn" ? "text-amber-300" : "text-white";

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-white/10 bg-white/5 px-5 py-3 backdrop-blur-sm">
      {stats.map((s, i) => (
        <div key={s.label} className="flex items-center gap-6">
          {i > 0 && <div className="hidden h-8 w-px bg-white/15 sm:block -ml-3" />}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9bb8d4]">{s.label}</div>
            <div className={`font-display text-xl font-bold tracking-tight tabular-nums ${color(s.accent)}`}>
              {s.value}
            </div>
            {s.sub && <div className="text-[10px] text-[#9bb8d4] mt-0.5 truncate max-w-[160px]">{s.sub}</div>}

          </div>
        </div>
      ))}
    </div>
  );
}
