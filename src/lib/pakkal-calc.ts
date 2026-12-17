// Pakkal entry calculations.
//
// Production Flow stores a per-design Pakkal requirement (sum of meters in
// `pakkal_details`). Each Pakkal entry "gives" some metres to a weaver for a
// design; the requirement defines what one full PT page consumes, and any
// excess is held against the next job for the same (weaver, design).

import type { Row } from "@/lib/formula";
import { sumPakkalMeter, type PakkalDetail } from "@/components/production/PakkalDetailsEditor";

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

/** Sum of pakkal_details meters on the Production-Flow row that best matches
 *  this (weaver, design, bill_no). Prefers exact bill_no match; falls back to
 *  the latest PF row for the same design (and weaver if any). Returns 0 when
 *  nothing is found — caller can show a hint in the UI. */
export function findPerPageMeter(
  pfRows: Row[],
  args: { weaver?: unknown; design?: unknown; bill_no?: unknown },
): number {
  const w = norm(args.weaver);
  const d = norm(args.design);
  const b = norm(args.bill_no);

  if (!d) return 0;

  const byDesign = pfRows.filter((r) => norm(r.design) === d);
  if (byDesign.length === 0) return 0;

  let pick: Row | undefined;
  if (b) pick = byDesign.find((r) => norm(r.bill_no) === b);
  if (!pick && w) pick = byDesign.find((r) => norm(r.weaver) === w);
  if (!pick) pick = byDesign[byDesign.length - 1];

  const details = Array.isArray(pick?.pakkal_details)
    ? (pick!.pakkal_details as PakkalDetail[])
    : [];
  return sumPakkalMeter(details);
}

/** Same matching logic as findPerPageMeter, but returns the per-yarn
 *  pakkal_details array from the matched PF row (or [] when no match). */
export function findPerPageDetails(
  pfRows: Row[],
  args: { weaver?: unknown; design?: unknown; bill_no?: unknown },
): PakkalDetail[] {
  const w = norm(args.weaver);
  const d = norm(args.design);
  const b = norm(args.bill_no);
  if (!d) return [];
  const byDesign = pfRows.filter((r) => norm(r.design) === d);
  if (byDesign.length === 0) return [];
  let pick: Row | undefined;
  if (b) pick = byDesign.find((r) => norm(r.bill_no) === b);
  if (!pick && w) pick = byDesign.find((r) => norm(r.weaver) === w);
  if (!pick) pick = byDesign[byDesign.length - 1];
  return Array.isArray(pick?.pakkal_details)
    ? (pick!.pakkal_details as PakkalDetail[])
    : [];
}

/** Hold balance for (weaver, design) accumulated from prior Pakkal rows.
 *  Each prior row contributes excess_meter (which is given − requirement). */
export function findHoldBalance(
  pakkalRows: Row[],
  args: { weaver?: unknown; design?: unknown; excludeRowId?: string | null },
): number {
  const w = norm(args.weaver);
  const d = norm(args.design);
  if (!w || !d) return 0;
  let bal = 0;
  for (const r of pakkalRows) {
    if (args.excludeRowId && (r as { id?: string }).id === args.excludeRowId) continue;
    if (norm(r.weaver) !== w || norm(r.design) !== d) continue;
    bal += num(r.excess_meter);
  }
  return bal;
}

/** Per-yarn hold balance for (weaver, design). Walks prior Pakkal rows for the
 *  same weaver+design and accumulates (given − PF requirement) per yarn name,
 *  using the PF row matched at the time of that prior entry. */
export function findHoldBalanceByYarn(
  pakkalRows: Row[],
  pfRows: Row[],
  args: { weaver?: unknown; design?: unknown; excludeRowId?: string | null },
): { yarn: string; meters: number }[] {
  const w = norm(args.weaver);
  const d = norm(args.design);
  if (!w || !d) return [];

  const toCount = (c: unknown) => {
    const n = typeof c === "number" ? c : parseFloat(String(c ?? ""));
    return Number.isFinite(n) && n > 0 ? n : 1;
  };
  const toMeter = (m: unknown) => {
    const n = typeof m === "number" ? m : parseFloat(String(m ?? ""));
    return Number.isFinite(n) ? n : 0;
  };

  const map = new Map<string, number>();
  for (const r of pakkalRows) {
    if (args.excludeRowId && (r as { id?: string }).id === args.excludeRowId) continue;
    if (norm(r.weaver) !== w || norm(r.design) !== d) continue;

    const sets = Array.isArray(r.pakkal_sets) ? (r.pakkal_sets as PakkalDetail[]) : [];
    const pfDetails = findPerPageDetails(pfRows, {
      weaver: r.weaver,
      design: r.design,
      bill_no: r.bill_no,
    });

    const rowMap = new Map<string, { req: number; given: number }>();
    for (const pd of pfDetails) {
      const y = String(pd?.yarn ?? "").trim();
      if (!y) continue;
      const m = toCount(pd?.count) * toMeter(pd?.meter);
      const prev = rowMap.get(y) ?? { req: 0, given: 0 };
      prev.req += m;
      rowMap.set(y, prev);
    }
    for (const s of sets) {
      const y = String(s?.yarn ?? "").trim();
      if (!y) continue;
      const m = toCount(s?.count) * toMeter(s?.meter);
      const prev = rowMap.get(y) ?? { req: 0, given: 0 };
      prev.given += m;
      rowMap.set(y, prev);
    }
    for (const [yarn, v] of rowMap) {
      const excess = v.given - v.req;
      if (!excess) continue;
      map.set(yarn, (map.get(yarn) ?? 0) + excess);
    }
  }

  return Array.from(map.entries())
    .map(([yarn, meters]) => ({ yarn, meters: +meters.toFixed(3) }))
    .filter((r) => r.meters !== 0);
}

export type PakkalDerived = {
  per_page_meter: number;
  pakkal_given: number;
  effective_supply: number; // given + hold_before
  pages_full: number;
  last_page_meter: number;
  pt_end_page: number | "";
  excess_meter: number;
  hold_before: number;
  hold_after: number;
};

/** Pure derivation from form values + PF + prior pakkal rows. */
export function derivePakkal(args: {
  values: Row;
  pfRows: Row[];
  pakkalRows: Row[];
  editingRowId?: string | null;
}): PakkalDerived {
  const v = args.values;
  const sets = Array.isArray(v.pakkal_sets) ? (v.pakkal_sets as PakkalDetail[]) : [];
  const pakkal_given = sumPakkalMeter(sets);

  // Per-page metre: explicit override wins, else looked up from PF.
  const overridden = num(v.per_page_meter);
  const per_page_meter =
    overridden > 0
      ? overridden
      : findPerPageMeter(args.pfRows, { weaver: v.weaver, design: v.design, bill_no: v.bill_no });

  const hold_before = findHoldBalance(args.pakkalRows, {
    weaver: v.weaver,
    design: v.design,
    excludeRowId: args.editingRowId ?? null,
  });

  const effective_supply = pakkal_given + hold_before;

  let pages_full = 0;
  let last_page_meter = 0;
  let pt_end_page: number | "" = "";
  let excess_meter = 0;

  if (per_page_meter > 0) {
    pages_full = Math.floor(effective_supply / per_page_meter);
    last_page_meter = +(effective_supply - pages_full * per_page_meter).toFixed(3);

    const startRaw = parseInt(String(v.pt_no ?? ""), 10);
    if (Number.isFinite(startRaw)) {
      const totalPages = pages_full + (last_page_meter > 0 ? 1 : 0);
      pt_end_page = totalPages > 0 ? startRaw + totalPages - 1 : startRaw;
    }
    // Excess this entry consumes 1 page worth as the current job's requirement;
    // remainder (incl. any prior hold) becomes the new hold balance.
    excess_meter = +(effective_supply - per_page_meter).toFixed(3);
  }

  const hold_after = excess_meter; // running hold after this entry

  return {
    per_page_meter,
    pakkal_given,
    effective_supply,
    pages_full,
    last_page_meter,
    pt_end_page,
    excess_meter,
    hold_before,
    hold_after,
  };
}

/** Merge derived fields back into the row values for persistence. */
export function applyDerivedToValues(values: Row, d: PakkalDerived): Row {
  return {
    ...values,
    per_page_meter: d.per_page_meter || "",
    pakkal_given: d.pakkal_given || 0,
    pages_full: d.pages_full || 0,
    last_page_meter: d.last_page_meter || 0,
    pt_end_page: d.pt_end_page === "" ? "" : d.pt_end_page,
    excess_meter: d.excess_meter || 0,
    hold_after: d.hold_after || 0,
  };
}
