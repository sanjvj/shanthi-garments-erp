import { useMemo, useState } from "react";
import type { Row } from "@/lib/formula";

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}
function fmtMoney(n: number): string {
  return `₹${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}
function monthKey(dateStr: string): string {
  // expects yyyy-mm-dd or longer; falls back gracefully
  if (!dateStr) return "—";
  const m = dateStr.slice(0, 7);
  return /^\d{4}-\d{2}$/.test(m) ? m : "—";
}
function monthLabel(k: string): string {
  if (k === "—") return "Undated";
  const [y, m] = k.split("-").map(Number);
  const d = new Date(y, (m ?? 1) - 1, 1);
  return d.toLocaleString(undefined, { month: "short", year: "numeric" });
}

/**
 * Per-vendor monthly breakdown of Sizing out-source spend.
 * Source row uses: source === "Out-Source", outsource_name, outsource_amount, date (or finished_at).
 */
export function SizingOutsourceSummary({ rows }: { rows: Row[] }) {
  const data = useMemo(() => {
    type Bucket = { total: number; byMonth: Map<string, number>; count: number };
    const vendors = new Map<string, Bucket>();
    const monthSet = new Set<string>();
    for (const r of rows) {
      if (!r || typeof r !== "object") continue;
      if (r?.source !== "Out-Source") continue;
      const name = String(r?.outsource_name ?? "").trim() || "Unassigned";
      const amt = num(r?.outsource_amount);
      if (amt === 0) continue;
      const dateStr =
        String(r?.finished_at ?? r?.date ?? "").slice(0, 10) || String(r?.date ?? "");
      const mk = monthKey(dateStr);
      monthSet.add(mk);
      const b = vendors.get(name) ?? { total: 0, byMonth: new Map(), count: 0 };
      b.total += amt;
      b.count += 1;
      b.byMonth.set(mk, (b.byMonth.get(mk) ?? 0) + amt);
      vendors.set(name, b);
    }
    const months = Array.from(monthSet).sort().reverse();
    const list = Array.from(vendors, ([name, b]) => ({ name, ...b }))
      .sort((a, b) => b.total - a.total);
    const grand = list.reduce((s, v) => s + v.total, 0);
    return { list, months, grand };
  }, [rows]);

  const [picked, setPicked] = useState<string>("");
  const selected = picked || data.list[0]?.name || "";
  const selectedRow = data.list.find((v) => v.name === selected);

  return (
    <div className="erp-panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
            Sizing · Out-Source
          </div>
          <h3 className="font-display text-lg font-bold text-foreground">
            Vendor monthly breakdown
          </h3>
        </div>
        <span className="erp-pill bg-[#e8edf3] text-foreground">
          Grand total · {fmtMoney(data.grand)}
        </span>
      </div>

      {data.list.length === 0 ? (
        <div className="rounded-md border border-dashed border-border bg-muted/20 p-4 text-center text-xs text-muted-foreground">
          No out-source sizing entries yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Vendor totals */}
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Vendors
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {data.list.map((v) => {
                const active = v.name === selected;
                return (
                  <button
                    key={v.name}
                    onClick={() => setPicked(v.name)}
                    className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? "border-[#1e3a5f] bg-[#0f1b3d] text-white"
                        : "border-border bg-card text-foreground hover:bg-muted"
                    }`}
                  >
                    <span className="truncate font-medium">{v.name}</span>
                    <span className={active ? "text-white/90" : "text-primary"}>
                      {fmtMoney(v.total)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Monthly breakdown for the selected vendor */}
          <div className="lg:col-span-2">
            <div className="mb-1.5 flex items-end justify-between gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Monthly · {selected || "—"}
                </div>
                <div className="font-display text-xl font-bold text-foreground">
                  {selectedRow ? fmtMoney(selectedRow.total) : "—"}
                </div>
              </div>
              {selectedRow && (
                <div className="text-[10px] text-muted-foreground">
                  {selectedRow.count} {selectedRow.count === 1 ? "entry" : "entries"}
                </div>
              )}
            </div>
            <div className="overflow-x-auto rounded-md border border-border">
              <table className="w-full text-xs">
                <thead className="bg-[#f1f5f9] text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Month</th>
                    <th className="px-3 py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRow && data.months.map((m) => {
                    const v = selectedRow.byMonth.get(m);
                    if (!v) return null;
                    return (
                      <tr key={m} className="border-t border-border">
                        <td className="px-3 py-1.5 text-foreground">{monthLabel(m)}</td>
                        <td className="px-3 py-1.5 text-right font-medium text-foreground">
                          {fmtMoney(v)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
