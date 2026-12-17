// Soft cross-module link convention for data_rows.values.
//
// Downstream rows (e.g. Sizing) reference an upstream master row
// (e.g. Dyeing) via two fields stamped directly into `values`:
//
//   source_module: "dye"
//   source_row_id: "<data_rows.id>"
//
// No schema migration is required — these are just JSONB keys.

import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const TABLE_IDS = {
  dye: "73b04753-5f7b-4df1-be0b-5d6989734f4e",
  size: "4d720b99-c38d-4d65-89d3-321d85627274",
} as const;

export type LinkedRow = {
  id: string;
  date: string;
  process: string;
  colour: string;
  qty: number;
  rate: number;
  source_module?: string;
  source_row_id?: string;
};

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));

/** Fetch recent In-House Dying entries (last `days` days) as upstream options. */
export function useUpstreamDyingRows(days = 45) {
  return useQuery({
    queryKey: ["upstream-dying-rows", days],
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - days);
      const sinceStr = since.toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("data_rows")
        .select("id,values,sort_order")
        .eq("table_id", TABLE_IDS.dye)
        .order("sort_order", { ascending: false })
        .limit(500);
      if (error) throw error;
      const rows: LinkedRow[] = [];
      for (const r of data ?? []) {
        const v = (r.values ?? {}) as Record<string, unknown>;
        if (v.out_type !== "In-House") continue;
        if (v.main_category === "Boiling") continue; // boiling not a sizing source
        const date = str(v.date).slice(0, 10);
        if (!date || date < sinceStr) continue;
        const colour = str(v.colour).trim();
        if (!colour) continue;
        rows.push({
          id: r.id as string,
          date,
          process: str(v.process),
          colour,
          qty: num(v.qty),
          rate: num(v.rate),
        });
      }
      return rows;
    },
    staleTime: 30_000,
  });
}

/** Fetch all sizing rows that carry a source_row_id pointing into dyeing. */
export function useDownstreamSizingLinks() {
  return useQuery({
    queryKey: ["downstream-sizing-links"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("data_rows")
        .select("id,values")
        .eq("table_id", TABLE_IDS.size)
        .limit(2000);
      if (error) throw error;
      const map = new Map<string, number>(); // dyeing row id -> count of sizing entries linking it
      for (const r of data ?? []) {
        const v = (r.values ?? {}) as Record<string, unknown>;
        const src = str(v.source_row_id);
        if (!src) continue;
        map.set(src, (map.get(src) ?? 0) + 1);
      }
      return map;
    },
    staleTime: 30_000,
  });
}

/**
 * Looks through `existing` rows for a content-duplicate candidate.
 * Matches on (date, colour, qty) — ignores rate so a rate typo still
 * flags as a likely double-entry.
 */
export function findDuplicateCandidate(
  existing: Array<{ id: string; values: Record<string, unknown> }>,
  candidate: { date: string; colour?: string; qty?: number; process?: string },
): { id: string; values: Record<string, unknown> } | null {
  const targetDate = candidate.date.slice(0, 10);
  const targetColour = (candidate.colour ?? "").trim().toLowerCase();
  const targetQty = Number(candidate.qty ?? 0);
  const targetProcess = (candidate.process ?? "").trim().toLowerCase();
  for (const r of existing) {
    const v = r.values ?? {};
    if (str(v.date).slice(0, 10) !== targetDate) continue;
    if (targetColour && str(v.colour).trim().toLowerCase() !== targetColour)
      continue;
    if (
      targetProcess &&
      str(v.process).trim().toLowerCase() !== targetProcess
    )
      continue;
    if (targetQty > 0 && Math.abs(num(v.qty) - targetQty) > 0.001) continue;
    return r;
  }
  return null;
}
