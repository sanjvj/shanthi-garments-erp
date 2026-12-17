import { useMemo, useState } from "react";
import type { Row } from "@/lib/formula";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Sizing — Colours running in a chosen date range.
 * Defaults to today; user can pick any From/To window.
 */
export function SizingColorsCard({ rows }: { rows: Row[] }) {
  const [from, setFrom] = useState<string>(todayIso());
  const [to, setTo] = useState<string>(todayIso());

  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      const d = String(r?.date ?? "").slice(0, 10);
      if (!d) continue;
      if (from && d < from) continue;
      if (to && d > to) continue;
      const colour = String(r?.colour ?? "").trim();
      if (!colour) continue;
      m.set(colour, (m.get(colour) ?? 0) + 1);
    }
    return Array.from(m, ([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
  }, [rows, from, to]);

  return (
    <div
      className="flex flex-col gap-3 overflow-hidden rounded-lg border border-white/5 p-3 text-white shadow-sm"
      style={{
        background: "linear-gradient(135deg, #0d4f5c 0%, #176b7a 100%)",
        minHeight: 168,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
            Sizing · Colours Running
          </div>
          <div className="mt-0.5 text-[10px] italic opacity-65">
            Pick a date range — defaults to today
          </div>
        </div>
        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
          {groups.length} {groups.length === 1 ? "colour" : "colours"}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[10px]">
        <label className="flex items-center gap-1">
          <span className="opacity-75">From</span>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[11px] text-white outline-none"
          />
        </label>
        <label className="flex items-center gap-1">
          <span className="opacity-75">To</span>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[11px] text-white outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const t = todayIso();
            setFrom(t);
            setTo(t);
          }}
          className="ml-auto rounded border border-white/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wider hover:bg-white/10"
        >
          Today
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {groups.length === 0 ? (
          <div className="py-4 text-center text-[11px] opacity-70">
            No colours in this range.
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {groups.map((g) => (
              <span
                key={g.k}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium"
                title={`${g.v} entr${g.v === 1 ? "y" : "ies"}`}
              >
                {g.k}
                <span className="opacity-70">× {g.v}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
