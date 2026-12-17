import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LinkBadge } from "@/components/shared/LinkBadge";

import { useDownstreamSizingLinks } from "@/lib/cross-module-links";

type RawRow = {
  id: string;
  sort_order: number;
  values: Record<string, unknown>;
};

type LedgerRow = {
  id: string;
  sortOrder: number;
  isBoiling: boolean;
  process: string;
  colour: string;
  qty: number;
  rate: number;
  total: number;
  values: Record<string, unknown>;
};

const inr = (n: number) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};

export function InHouseDailyLedger({ tableId }: { tableId: string }) {
  const { data: rows = [] } = useQuery({
    queryKey: ["data_rows", tableId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows")
        .select("id,sort_order,values")
        .eq("table_id", tableId)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as RawRow[];
    },
  });
  const { data: sizingLinks } = useDownstreamSizingLinks();

  const groups = useMemo(() => {
    const byDate = new Map<string, LedgerRow[]>();
    for (const r of rows) {
      const v = r.values ?? {};
      if ((v as Record<string, unknown>).out_type !== "In-House") continue;
      const date = String((v as Record<string, unknown>).date ?? "");
      if (!date) continue;
      const isBoiling =
        (v as Record<string, unknown>).main_category === "Boiling" ||
        (!((v as Record<string, unknown>).process) &&
          !((v as Record<string, unknown>).colour));
      const qty = num((v as Record<string, unknown>).qty);
      const rate = num((v as Record<string, unknown>).rate);
      const lt = (v as Record<string, unknown>).line_total;
      const total = lt !== undefined && lt !== null && lt !== "" ? num(lt) : qty * rate;
      const lr: LedgerRow = {
        id: r.id,
        sortOrder: r.sort_order,
        isBoiling,
        process: isBoiling
          ? "Boiling"
          : String((v as Record<string, unknown>).process ?? ""),
        colour: isBoiling
          ? "—"
          : String((v as Record<string, unknown>).colour ?? "—"),
        qty,
        rate,
        total,
        values: v as Record<string, unknown>,
      };
      if (!byDate.has(date)) byDate.set(date, []);
      byDate.get(date)!.push(lr);
    }

    const out = Array.from(byDate.entries()).map(([date, items]) => {
      const sorted = [...items].sort((a, b) => {
        if (a.isBoiling !== b.isBoiling) return a.isBoiling ? 1 : -1;
        if (a.process !== b.process) return a.process.localeCompare(b.process);
        return a.sortOrder - b.sortOrder;
      });
      const grandTotal = sorted.reduce((s, r) => s + r.total, 0);
      return { date, rows: sorted, grandTotal };
    });
    out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    return out;
  }, [rows]);

  type Filter = "all" | "dying" | "boiling";
  const [filterByDate, setFilterByDate] = useState<Record<string, Filter>>({});
  const getFilter = (d: string): Filter => filterByDate[d] ?? "all";
  const setFilter = (d: string, f: Filter) =>
    setFilterByDate((prev) => ({ ...prev, [d]: f }));

  if (groups.length === 0) return null;


  return (
    <Card className="border-border bg-card p-4 font-[Poppins]">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          In-House Daily Ledger
        </h3>
        <span className="text-xs text-muted-foreground">
          {groups.length} {groups.length === 1 ? "day" : "days"}
        </span>
      </div>

      <Accordion type="multiple" className="space-y-2">
        {groups.map((g) => {
          let dateLabel = g.date;
          try {
            dateLabel = format(parseISO(g.date), "dd/MM/yyyy");
          } catch {
            /* keep raw */
          }
          return (
            <AccordionItem
              key={g.date}
              value={g.date}
              className="overflow-hidden rounded-lg border border-border bg-background"
            >
              <AccordionTrigger className="px-4 py-3 hover:no-underline hover:bg-muted/40">
                <div className="flex w-full items-center justify-between gap-3 pr-2">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-foreground tabular-nums">
                      {dateLabel}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {g.rows.length} {g.rows.length === 1 ? "entry" : "entries"}
                    </span>
                  </div>
                  <Badge
                    variant="secondary"
                    className="rounded-full px-3 py-0.5 text-sm font-semibold tabular-nums text-primary"
                  >
                    ₹{inr(g.grandTotal)}
                  </Badge>
                </div>
              </AccordionTrigger>
              <AccordionContent className="px-0 pb-0">
                {(() => {
                  const filter = getFilter(g.date);
                  const visibleRows = g.rows.filter((r) =>
                    filter === "all"
                      ? true
                      : filter === "dying"
                        ? !r.isBoiling
                        : r.isBoiling,
                  );
                  const visibleTotal = visibleRows.reduce((s, r) => s + r.total, 0);
                  return (
                    <div className="border-t border-border">
                      <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                        <div className="inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5">
                          {(["all", "dying", "boiling"] as const).map((opt) => {
                            const active = filter === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => setFilter(g.date, opt)}
                                className={cn(
                                  "rounded-full px-3 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors",
                                  active
                                    ? "bg-primary text-primary-foreground shadow-sm"
                                    : "text-muted-foreground hover:bg-background/60",
                                )}
                              >
                                {opt === "all"
                                  ? "All"
                                  : opt === "dying"
                                    ? "Dying"
                                    : "Boiling"}
                              </button>
                            );
                          })}
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          Showing {visibleRows.length} of {g.rows.length}
                        </span>
                      </div>
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/40 hover:bg-muted/40">
                            <TableHead className="w-14 text-xs uppercase tracking-wider">
                              S.No
                            </TableHead>
                            <TableHead className="text-xs uppercase tracking-wider">
                              Process
                            </TableHead>
                            <TableHead className="text-xs uppercase tracking-wider">
                              Color
                            </TableHead>
                            <TableHead className="text-right text-xs uppercase tracking-wider">
                              Qty
                            </TableHead>
                            <TableHead className="text-right text-xs uppercase tracking-wider">
                              Rate / Kettu
                            </TableHead>
                            <TableHead className="text-right text-xs uppercase tracking-wider">
                              Total
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {visibleRows.length === 0 ? (
                            <TableRow>
                              <TableCell
                                colSpan={6}
                                className="py-8 text-center text-sm text-muted-foreground"
                              >
                                No {filter} entries for this day
                              </TableCell>
                            </TableRow>
                          ) : (
                            visibleRows.map((r, i) => (
                              <TableRow key={r.id}>
                                <TableCell className="tabular-nums text-muted-foreground">
                                  {i + 1}
                                </TableCell>
                                <TableCell>
                                  {r.isBoiling ? (
                                    <Badge
                                      variant="outline"
                                      className="border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                    >
                                      Boiling
                                    </Badge>
                                  ) : (
                                    <span className="font-medium text-foreground">
                                      {r.process || "—"}
                                    </span>
                                  )}
                                </TableCell>
                                <TableCell className="text-foreground">
                                  <div className="flex items-center gap-1.5">
                                    <span>{r.colour || "—"}</span>
                                    {!r.isBoiling && sizingLinks?.has(r.id) && (
                                      <LinkBadge
                                        tone="out"
                                        label={`Sizing × ${sizingLinks.get(r.id)}`}
                                        title="This Dyeing entry is linked from Sizing"
                                      />
                                    )}
                                  </div>
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {inr(r.qty)}
                                </TableCell>
                                <TableCell className="text-right tabular-nums">
                                  {inr(r.rate)}
                                </TableCell>
                                <TableCell className="text-right font-medium tabular-nums">
                                  ₹{inr(r.total)}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                        <TableFooter>
                          <TableRow className="bg-muted/60 hover:bg-muted/60">
                            <TableCell
                              colSpan={5}
                              className="text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                            >
                              Grand Total
                            </TableCell>
                            <TableCell className="text-right text-base font-semibold tabular-nums text-primary">
                              ₹{inr(visibleTotal)}
                            </TableCell>
                            
                          </TableRow>
                        </TableFooter>
                      </Table>
                    </div>
                  );
                })()}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </Card>
  );
}
