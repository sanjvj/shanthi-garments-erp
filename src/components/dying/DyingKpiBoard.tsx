import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Row } from "@/lib/formula";

const DYING_LOG_TABLE_ID = "73b04753-5f7b-4df1-be0b-5d6989734f4e";

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function fmt(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function DyingKpiBoard() {
  const { data: rawRows, isLoading } = useQuery({
    queryKey: ["data_rows", DYING_LOG_TABLE_ID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows")
        .select("*")
        .eq("table_id", DYING_LOG_TABLE_ID)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows: Row[] = Array.isArray(rawRows)
    ? rawRows.map((r) =>
        r?.values && typeof r.values === "object" ? (r.values as Row) : ({} as Row),
      )
    : [];

  const safeRows: Row[] = Array.isArray(rows) ? rows : [];

  if (isLoading && safeRows.length === 0) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-white/5 bg-muted/20 p-2" style={{ minHeight: 126 }} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
      <ColourwiseCard rows={safeRows} />
      <DatewiseCard rows={safeRows} />
      <SourceSplitCard rows={safeRows} />
      <CostSplitCard rows={safeRows} />
      <PendingWipCard rows={safeRows} />
    </div>
  );
}

function isOut(r: Row): boolean {
  return r?.out_type === "Out-Source";
}
function fmtInr(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/* ---------------- Card shell ---------------- */

function CardShell({
  title,
  subtitle,
  toolbar,
  children,
  tone = "navy",
}: {
  title: string;
  subtitle?: string;
  toolbar?: React.ReactNode;
  children: React.ReactNode;
  tone?: "navy" | "teal" | "amber" | "rust";
}) {
  const grad: Record<string, string> = {
    navy: "linear-gradient(135deg, #0f1b3d 0%, #1e3a5f 100%)",
    teal: "linear-gradient(135deg, #0d4f5c 0%, #176b7a 100%)",
    amber: "linear-gradient(135deg, #6b4a0d 0%, #a3711a 100%)",
    rust: "linear-gradient(135deg, #5c2018 0%, #8a3a2b 100%)",
  };
  return (
    <div
      className="flex flex-col gap-2 overflow-hidden rounded-lg border border-white/5 p-2 text-white shadow-sm"
      style={{ background: grad[tone], minHeight: 126 }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
            {title}
          </div>
          {subtitle && (
            <div className="mt-0.5 text-[10px] italic opacity-65">{subtitle}</div>
          )}
        </div>
        {toolbar}
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

/* ---------------- 1. Colour-wise ---------------- */

function ColourwiseCard({ rows }: { rows: Row[] }) {
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const key = String(r?.colour ?? "").trim();
      if (!key) continue;
      m.set(key, (m.get(key) ?? 0) + num(r?.finished));
    }
    const arr = Array.from(m, ([k, v]) => ({ k, v }));
    arr.sort((a, b) => (sortDir === "desc" ? b.v - a.v : a.v - b.v));
    return arr;
  }, [rows, sortDir]);

  const [picked, setPicked] = useState<string>("");
  const selected = picked || groups[0]?.k || "";
  const selectedVal = groups.find((g) => g.k === selected)?.v ?? 0;
  const total = groups.reduce((s, g) => s + g.v, 0);

  return (
    <CardShell
      title="Dying Finished Yarn — Colour-wise"
      subtitle="Filter & Sort"
      tone="navy"
      toolbar={
        <button
          className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wider hover:bg-white/10"
          onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
          title="Toggle sort"
        >
          {sortDir === "desc" ? "↓ High" : "↑ Low"}
        </button>
      }
    >
      <select
        value={selected}
        onChange={(e) => setPicked(e.target.value)}
        className="w-full rounded border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-white outline-none"
      >
        {groups.length === 0 && <option value="">No colours yet</option>}
        {groups.map((g) => (
          <option key={g.k} value={g.k} className="text-foreground">
            {g.k} — {fmt(g.v)}
          </option>
        ))}
      </select>
      <div className="mt-1 text-2xl font-bold leading-none">{fmt(selectedVal)}</div>
      <div className="text-[10px] opacity-80">Kettu · {selected || "—"}</div>
      <div className="mt-1 text-[10px] opacity-70">
        {groups.length} {groups.length === 1 ? "colour" : "colours"} · total {fmt(total)} Kettu
      </div>
    </CardShell>
  );
}

/* ---------------- 2. Date-wise ---------------- */

function DatewiseCard({ rows }: { rows: Row[] }) {
  const [sortMode, setSortMode] = useState<"date_desc" | "date_asc" | "val_desc" | "val_asc">("date_desc");

  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const d = String(r?.date ?? "").trim();
      if (!d) continue;
      m.set(d, (m.get(d) ?? 0) + num(r?.finished));
    }
    const arr = Array.from(m, ([k, v]) => ({ k, v }));
    arr.sort((a, b) => {
      switch (sortMode) {
        case "date_desc": return a.k < b.k ? 1 : -1;
        case "date_asc": return a.k < b.k ? -1 : 1;
        case "val_desc": return b.v - a.v;
        case "val_asc": return a.v - b.v;
      }
    });
    return arr;
  }, [rows, sortMode]);

  const [picked, setPicked] = useState<string>("");
  const selected = picked || groups[0]?.k || "";
  const selectedVal = groups.find((g) => g.k === selected)?.v ?? 0;
  const total = groups.reduce((s, g) => s + g.v, 0);

  return (
    <CardShell
      title="Dying Finished Yarn — Date-wise"
      subtitle="Filter & Sort"
      tone="teal"
      toolbar={
        <select
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as typeof sortMode)}
          className="rounded border border-white/15 bg-white/10 px-1 py-0.5 text-[10px] uppercase tracking-wider text-white outline-none"
        >
          <option value="date_desc" className="text-foreground">Newest</option>
          <option value="date_asc" className="text-foreground">Oldest</option>
          <option value="val_desc" className="text-foreground">Top qty</option>
          <option value="val_asc" className="text-foreground">Low qty</option>
        </select>
      }
    >
      <select
        value={selected}
        onChange={(e) => setPicked(e.target.value)}
        className="w-full rounded border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] text-white outline-none"
      >
        {groups.length === 0 && <option value="">No dates yet</option>}
        {groups.map((g) => (
          <option key={g.k} value={g.k} className="text-foreground">
            {g.k} — {fmt(g.v)}
          </option>
        ))}
      </select>
      <div className="mt-1 text-2xl font-bold leading-none">{fmt(selectedVal)}</div>
      <div className="text-[10px] opacity-80">Kettu · {selected || "—"}</div>
      <div className="mt-1 text-[10px] opacity-70">
        {groups.length} {groups.length === 1 ? "day" : "days"} · total {fmt(total)} Kettu
      </div>
    </CardShell>
  );
}

/* ---------------- Stage bucket helper ---------------- */

function bucket(r: Row): "boiling" | "dyeing" {
  const mc = String(r?.main_category ?? "").trim().toLowerCase();
  return mc === "boiling" ? "boiling" : "dyeing";
}

function StageBlock({
  label,
  inHouse,
  outSource,
  grand,
  prefix = "",
  suffix = "Kettu",
  inrFormat = false,
}: {
  label: string;
  inHouse: number;
  outSource: number;
  grand: number;
  prefix?: string;
  suffix?: string;
  inrFormat?: boolean;
}) {
  const subTotal = inHouse + outSource;
  const stagePct = grand > 0 ? (subTotal / grand) * 100 : 0;
  const inPct = subTotal > 0 ? (inHouse / subTotal) * 100 : 0;
  const outPct = subTotal > 0 ? (outSource / subTotal) * 100 : 0;
  const fmtV = (n: number) => (inrFormat ? fmtInr(n) : fmt(n));
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider opacity-85">
          {label}
        </div>
        <div className="text-[10px] opacity-70">{stagePct.toFixed(1)}%</div>
      </div>
      <div className="mt-0.5 text-base font-bold leading-tight">
        {prefix}
        {fmtV(subTotal)}
      </div>
      <div className="mt-0.5 text-[10px] opacity-80">
        In-House {prefix}
        {fmtV(inHouse)} · Out-Source {prefix}
        {fmtV(outSource)}
      </div>
      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div className="flex h-full">
          <div style={{ width: `${inPct}%`, background: "#73ffb8" }} />
          <div style={{ width: `${outPct}%`, background: "#ffb199" }} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- 3. Total Dyed Yarn (Qty split by stage) ---------------- */

function SourceSplitCard({ rows }: { rows: Row[] }) {
  const agg = useMemo(() => {
    const a = {
      boiling: { inHouse: 0, outSource: 0 },
      dyeing: { inHouse: 0, outSource: 0 },
    };
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const b = bucket(r);
      // Boiling: count full qty. Dyeing: count only finished output.
      const v = b === "dyeing" ? num(r?.finished) : num(r?.qty);
      if (isOut(r)) a[b].outSource += v;
      else a[b].inHouse += v;
    }
    return a;
  }, [rows]);

  const grand =
    agg.boiling.inHouse + agg.boiling.outSource + agg.dyeing.inHouse + agg.dyeing.outSource;

  return (
    <CardShell title="Total Dyed Yarn" subtitle="By Stage · In-House vs Out-Source" tone="amber">
      <div className="flex flex-col gap-2">
        <StageBlock label="Boiling" inHouse={agg.boiling.inHouse} outSource={agg.boiling.outSource} grand={grand} />
        <StageBlock label="Dyeing" inHouse={agg.dyeing.inHouse} outSource={agg.dyeing.outSource} grand={grand} />
      </div>
      <div className="mt-1 text-[10px] opacity-80">Grand total · {fmt(grand)} Kettu</div>
    </CardShell>
  );
}

/* ---------------- 4. Total Dying Cost (₹) split by stage ---------------- */

function CostSplitCard({ rows }: { rows: Row[] }) {
  const agg = useMemo(() => {
    const a = {
      boiling: { inHouse: 0, outSource: 0 },
      dyeing: { inHouse: 0, outSource: 0 },
    };
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const b = bucket(r);
      if (isOut(r)) {
        a[b].outSource += num(r?.outsource_amount);
      } else {
        const lt = r?.line_total;
        const amount =
          lt !== undefined && lt !== null && lt !== ""
            ? num(lt)
            : num(r?.qty) * num(r?.rate);
        // Fall back to legacy day1+day2+day3 if no line_total/qty*rate available.
        a[b].inHouse += amount > 0 ? amount : num(r?.day1) + num(r?.day2) + num(r?.day3);
      }
    }
    return a;
  }, [rows]);

  const grand =
    agg.boiling.inHouse + agg.boiling.outSource + agg.dyeing.inHouse + agg.dyeing.outSource;

  return (
    <CardShell title="Total Dying Cost (₹)" subtitle="By Stage · Wages vs Out-Source bills" tone="teal">
      <div className="flex flex-col gap-2">
        <StageBlock label="Boiling" inHouse={agg.boiling.inHouse} outSource={agg.boiling.outSource} grand={grand} prefix="₹" suffix="" inrFormat />
        <StageBlock label="Dyeing" inHouse={agg.dyeing.inHouse} outSource={agg.dyeing.outSource} grand={grand} prefix="₹" suffix="" inrFormat />
      </div>
      <div className="mt-1 text-[10px] opacity-80">Grand total · ₹{fmtInr(grand)}</div>
    </CardShell>
  );
}


/* ---------------- 5. Pending Yarn (WIP) ---------------- */

function PendingWipCard({ rows }: { rows: Row[] }) {
  const { inHouse, outSource } = useMemo(() => {
    let inH = 0, out = 0;
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const pending = Math.max(0, num(r?.qty) - num(r?.finished));
      if (isOut(r)) out += pending;
      else inH += pending;
    }
    return { inHouse: inH, outSource: out };
  }, [rows]);

  const total = inHouse + outSource;
  const inPct = total > 0 ? (inHouse / total) * 100 : 0;
  const outPct = total > 0 ? (outSource / total) * 100 : 0;

  return (
    <CardShell title="Pending Yarn (WIP)" subtitle="Qty − Finished, by Out Type" tone="rust">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">In-House</div>
          <div className="text-lg font-bold leading-none">{fmt(inHouse)}</div>
          <div className="text-[10px] opacity-70">Kettu · {inPct.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">Out-Source</div>
          <div className="text-lg font-bold leading-none">{fmt(outSource)}</div>
          <div className="text-[10px] opacity-70">Kettu · {outPct.toFixed(1)}%</div>
        </div>
      </div>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/10">
        <div className="flex h-full">
          <div style={{ width: `${inPct}%`, background: "#73ffb8" }} />
          <div style={{ width: `${outPct}%`, background: "#ffb199" }} />
        </div>
      </div>
      <div className="mt-1 text-[10px] opacity-80">Total pending · {fmt(total)} Kettu</div>
    </CardShell>
  );
}
