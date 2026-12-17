import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const YARN_TABLE_ID = "8f0dafcf-1a4f-406a-80a3-fd4d6628821b";
const ISSUED_STATUS = "Available in Boiling & Dyeing";

type YarnRow = {
  id: string;
  values: Record<string, unknown>;
};

export function AvailableStockPanel() {
  const [millFilter, setMillFilter] = useState("");

  const { data: rows = [] } = useQuery({
    queryKey: ["data_rows", YARN_TABLE_ID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows")
        .select("id, values")
        .eq("table_id", YARN_TABLE_ID)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as YarnRow[];
    },
  });

  const issued = useMemo(
    () => rows.filter((r) => String(r.values?.status ?? "") === ISSUED_STATUS),
    [rows],
  );

  const millOptions = useMemo(() => {
    const s = new Set<string>();
    for (const r of issued) {
      const m = String(r.values?.tracking_id ?? "").trim();
      if (m) s.add(m);
    }
    return Array.from(s).sort();
  }, [issued]);

  const filtered = useMemo(
    () => (millFilter ? issued.filter((r) => String(r.values?.tracking_id ?? "") === millFilter) : issued),
    [issued, millFilter],
  );

  const groups = useMemo(() => {
    const m = new Map<string, YarnRow[]>();
    for (const r of filtered) {
      const key = String(r.values?.tracking_id ?? "Unassigned");
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(r);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  return (
    <div className="erp-panel overflow-hidden">
      <div className="erp-panel-header">
        <div className="flex items-center gap-2">
          <div className="erp-panel-title">Available Stock</div>
          <span className="erp-pill bg-muted text-muted-foreground">{filtered.length} rows</span>
        </div>
        <label className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Mill:</span>
          <select
            value={millFilter}
            onChange={(e) => setMillFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
          >
            <option value="">All Mills</option>
            {millOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="py-8 text-center text-sm text-muted-foreground">
          No issued stock yet. Use the Issue action on the Raw Yarn page to send stock here.
        </div>
      ) : (
        <div className="space-y-4 p-2">
          {groups.map(([mill, items]) => (
            <div key={mill} className="rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <div className="text-sm font-semibold text-foreground">{mill}</div>
                <span className="erp-pill bg-muted text-muted-foreground">{items.length}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-1.5 text-left font-medium">S.No</th>
                      <th className="px-3 py-1.5 text-left font-medium">Date</th>
                      <th className="px-3 py-1.5 text-left font-medium">Bill No</th>
                      <th className="px-3 py-1.5 text-left font-medium">Source Mill</th>
                      <th className="px-3 py-1.5 text-right font-medium">Out</th>
                      <th className="px-3 py-1.5 text-left font-medium">Tracking ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((r) => (
                      <tr key={r.id} className="border-t border-border">
                        <td className="px-3 py-1.5">{String(r.values?.sno ?? "—")}</td>
                        <td className="px-3 py-1.5">{String(r.values?.date ?? "—").slice(0, 10) || "—"}</td>
                        <td className="px-3 py-1.5">{String(r.values?.bill_no ?? "—")}</td>
                        <td className="px-3 py-1.5">{String(r.values?.mill ?? "—")}</td>
                        <td className="px-3 py-1.5 text-right">{String(r.values?.out_qty ?? "—")}</td>
                        <td className="px-3 py-1.5">{String(r.values?.tracking_id ?? "—")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
