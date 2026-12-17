// Helpers for dashboard widgets: aggregate rows into chart-ready series.

import type { Row } from "./formula";

export type Agg = "SUM" | "AVG" | "COUNT" | "MIN" | "MAX";

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

export type Point = { x: string; y: number };

export function groupAndAggregate(
  rows: Row[],
  xKey: string,
  yKey: string,
  agg: Agg,
  limit?: number,
): Point[] {
  const buckets = new Map<string, number[]>();
  for (const r of rows) {
    const xv = r[xKey];
    const x = xv === null || xv === undefined || xv === "" ? "—" : String(xv);
    const y = num(r[yKey]);
    if (!buckets.has(x)) buckets.set(x, []);
    buckets.get(x)!.push(y);
  }
  const out: Point[] = [];
  for (const [x, ys] of buckets) {
    let y = 0;
    if (agg === "SUM") y = ys.reduce((a, b) => a + b, 0);
    else if (agg === "AVG") y = ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0;
    else if (agg === "COUNT") y = ys.length;
    else if (agg === "MIN") y = Math.min(...ys);
    else if (agg === "MAX") y = Math.max(...ys);
    out.push({ x, y: Math.round(y * 100) / 100 });
  }
  out.sort((a, b) => (a.x < b.x ? -1 : a.x > b.x ? 1 : 0));
  return typeof limit === "number" && limit > 0 ? out.slice(-limit) : out;
}

export const WIDGET_TYPES = ["kpi_group", "bar", "line", "pie", "table"] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

export type WidgetConfig =
  | { kpi_ids: string[] }
  | { table_id: string; x_column: string; y_column: string; agg: Agg; limit?: number }
  | { table_id: string; label_column: string; value_column: string; agg: Agg; limit?: number }
  | { table_id: string; columns: string[]; limit: number };
