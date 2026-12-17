import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Row } from "@/lib/formula";

const SIZING_LOG_TABLE_ID = "4d720b99-c38d-4d65-89d3-321d85627274";

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function fmt(n: number, digits = 0): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function fmtInr(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

function isOut(r: Row): boolean {
  return r?.source === "Out-Source";
}

export function SizingKpiBoard() {
  const { data: rawRows, isLoading } = useQuery({
    queryKey: ["data_rows", SIZING_LOG_TABLE_ID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows")
        .select("*")
        .eq("table_id", SIZING_LOG_TABLE_ID)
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

  if (isLoading && rows.length === 0) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-lg border border-white/5 bg-muted/20 p-3" style={{ minHeight: 168 }} />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
      <ColourwiseCard rows={rows} />
      <DatewiseCard rows={rows} />
      <VolumeSplitCard rows={rows} />
      <CostSplitCard rows={rows} />
      <PendingWipCard rows={rows} />
    </div>
  );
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
      className="flex flex-col gap-3 overflow-hidden rounded-lg border border-white/5 p-3 text-white shadow-sm"
      style={{ background: grad[tone], minHeight: 168, fontFamily: '"Poppins", ui-sans-serif, system-ui, sans-serif' }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">{title}</div>
          {subtitle && <div className="mt-0.5 text-[10px] italic opacity-65">{subtitle}</div>}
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
      m.set(key, (m.get(key) ?? 0) + num(r?.qty));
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
      title="Sizing Volume — Colour-wise"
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
        className="w-full rounded border border-white/15 bg-white/10 px-2 py-1 text-[11px] text-white outline-none"
      >
        {groups.length === 0 && <option value="">No colours yet</option>}
        {groups.map((g) => (
          <option key={g.k} value={g.k} className="text-foreground">
            {g.k} — {fmt(g.v)}
          </option>
        ))}
      </select>
      <div className="mt-2 text-3xl font-bold leading-none">{fmt(selectedVal)}</div>
      <div className="text-[10px] opacity-80">Pcs · {selected || "—"}</div>
      <div className="mt-2 text-[10px] opacity-70">
        {groups.length} {groups.length === 1 ? "colour" : "colours"} · total {fmt(total)} Pcs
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
      m.set(d, (m.get(d) ?? 0) + num(r?.qty));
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
      title="Sizing Volume — Date-wise"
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
        className="w-full rounded border border-white/15 bg-white/10 px-2 py-1 text-[11px] text-white outline-none"
      >
        {groups.length === 0 && <option value="">No dates yet</option>}
        {groups.map((g) => (
          <option key={g.k} value={g.k} className="text-foreground">
            {g.k} — {fmt(g.v)}
          </option>
        ))}
      </select>
      <div className="mt-2 text-3xl font-bold leading-none">{fmt(selectedVal)}</div>
      <div className="text-[10px] opacity-80">Pcs · {selected || "—"}</div>
      <div className="mt-2 text-[10px] opacity-70">
        {groups.length} {groups.length === 1 ? "day" : "days"} · total {fmt(total)} Pcs
      </div>
    </CardShell>
  );
}

/* ---------------- 3. Total Sized Pieces (Qty split) ---------------- */

function VolumeSplitCard({ rows }: { rows: Row[] }) {
  const { inHouse, outSource } = useMemo(() => {
    let inH = 0, out = 0;
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const v = num(r?.qty);
      if (isOut(r)) out += v;
      else inH += v;
    }
    return { inHouse: inH, outSource: out };
  }, [rows]);

  const total = inHouse + outSource;
  const inPct = total > 0 ? (inHouse / total) * 100 : 0;
  const outPct = total > 0 ? (outSource / total) * 100 : 0;

  return (
    <CardShell title="Total Sized Pieces" subtitle="Qty by Source" tone="amber">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">In-House</div>
          <div className="text-2xl font-bold leading-none">{fmt(inHouse)}</div>
          <div className="text-[10px] opacity-70">Pcs · {inPct.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">Out-Source</div>
          <div className="text-2xl font-bold leading-none">{fmt(outSource)}</div>
          <div className="text-[10px] opacity-70">Pcs · {outPct.toFixed(1)}%</div>
        </div>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div className="flex h-full">
          <div style={{ width: `${inPct}%`, background: "#73ffb8" }} />
          <div style={{ width: `${outPct}%`, background: "#ffb199" }} />
        </div>
      </div>
      <div className="mt-2 text-[10px] opacity-80">Grand total · {fmt(total)} Pcs</div>
    </CardShell>
  );
}

/* ---------------- 4. Total Sizing Cost (₹) ---------------- */

function CostSplitCard({ rows }: { rows: Row[] }) {
  const { inHouse, outSource } = useMemo(() => {
    let inH = 0, out = 0;
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      if (isOut(r)) {
        out += num(r?.outsource_amount);
      } else {
        inH += num(r?.sizing1) + num(r?.sizing2) + num(r?.sizing3);
      }
    }
    return { inHouse: inH, outSource: out };
  }, [rows]);

  const total = inHouse + outSource;
  const inPct = total > 0 ? (inHouse / total) * 100 : 0;
  const outPct = total > 0 ? (outSource / total) * 100 : 0;

  return (
    <CardShell title="Total Sizing Cost (₹)" subtitle="In-House totals vs Out-Source bills" tone="teal">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">In-House</div>
          <div className="text-2xl font-bold leading-none">₹{fmtInr(inHouse)}</div>
          <div className="text-[10px] opacity-70">{inPct.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">Out-Source</div>
          <div className="text-2xl font-bold leading-none">₹{fmtInr(outSource)}</div>
          <div className="text-[10px] opacity-70">{outPct.toFixed(1)}%</div>
        </div>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div className="flex h-full">
          <div style={{ width: `${inPct}%`, background: "#73ffb8" }} />
          <div style={{ width: `${outPct}%`, background: "#ffb199" }} />
        </div>
      </div>
      <div className="mt-2 text-[10px] opacity-80">Grand total · ₹{fmtInr(total)}</div>
    </CardShell>
  );
}

/* ---------------- 5. Pending Sizing (WIP) ---------------- */

function PendingWipCard({ rows }: { rows: Row[] }) {
  const { inHouse, outSource } = useMemo(() => {
    let inH = 0, out = 0;
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      if (r?.finished) continue;
      const pending = num(r?.qty);
      if (isOut(r)) out += pending;
      else inH += pending;
    }
    return { inHouse: inH, outSource: out };
  }, [rows]);

  const total = inHouse + outSource;
  const inPct = total > 0 ? (inHouse / total) * 100 : 0;
  const outPct = total > 0 ? (outSource / total) * 100 : 0;

  return (
    <CardShell title="Pending Sizing (WIP)" subtitle="Unfinished Qty, by Source" tone="rust">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">In-House</div>
          <div className="text-2xl font-bold leading-none">{fmt(inHouse)}</div>
          <div className="text-[10px] opacity-70">Pcs · {inPct.toFixed(1)}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider opacity-75">Out-Source</div>
          <div className="text-2xl font-bold leading-none">{fmt(outSource)}</div>
          <div className="text-[10px] opacity-70">Pcs · {outPct.toFixed(1)}%</div>
        </div>
      </div>
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div className="flex h-full">
          <div style={{ width: `${inPct}%`, background: "#73ffb8" }} />
          <div style={{ width: `${outPct}%`, background: "#ffb199" }} />
        </div>
      </div>
      <div className="mt-2 text-[10px] opacity-80">Total pending · {fmt(total)} Pcs</div>
    </CardShell>
  );
}
