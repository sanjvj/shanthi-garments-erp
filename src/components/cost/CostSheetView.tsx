import { useMemo, useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Save, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type AnyRow = Record<string, unknown>;

type PakkalEntry = {
  yarn: string;
  count: number;
  meter: number;
};

type PfBatch = {
  key: string; // bill_no|pt_no (or synthetic if both empty)
  design: string;
  date: string;
  bill_no: string;
  pt_no: string;
  kettu: number;
  kali: number;
  totalKali: number;
  sarees: number;
  bellu: number;
  end_date: string;
  paavuValue: number; // PF rate_per_saree ("PAVU VALUE INR") = weaver charge
  pakkalDetails: PakkalEntry[];
};

type Aggregates = {
  byDesign: Map<string, PfBatch[]>;
  rawYarnAvgPerKettu: number;
  boilAvgPerKettu: number;
  dyeAvgPerKettu: number;
  sizeAvgPerKettu: number;
  pakkalRateByYarn: Map<string, number>; // ₹/metre by yarn name from supplier entries
};

type CostSheetRow = {
  id?: string;
  design: string;
  raw_yarn_rate_per_kettu: number; // legacy; kept in payload
  raw_yarn_rate_override: number | null;
  boiling_material_rate_per_kettu: number;
  dye_material_rate_per_kettu: number;
  size_material_rate_per_kettu: number;
  boil_rate_override: number | null;
  dye_rate_override: number | null;
  size_rate_override: number | null;
  weaver_charge_override: number | null;
  pakkal_charge_override: number | null; // legacy
  pakkal_manual_costs: Record<string, number>; // keyed by `${batchKey}::${index}`
  folding_enabled: boolean;
  folding_rate_per_pc: number;
  transport: number;
  extra_charges: number;
  margin_targets: number[];
  selected_batch_key: string | null;
  notes: string | null;
};

const N = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const fmt = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

const fmt0 = (n: number) =>
  new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(n);

const batchKey = (bill: unknown, pt: unknown) =>
  `${String(bill ?? "").trim()}|${String(pt ?? "").trim()}`;

function useAggregates() {
  return useQuery({
    queryKey: ["cost-sheet-aggregates"],
    queryFn: async (): Promise<Aggregates> => {
      const { data: mods } = await supabase
        .from("modules")
        .select("id, slug")
        .in("slug", ["pf", "wp", "pakkal", "dye", "size", "yarn"]);
      const modIds = (mods ?? []).reduce<Record<string, string>>((acc, m) => {
        acc[m.slug] = m.id;
        return acc;
      }, {});

      const { data: tables } = await supabase
        .from("module_tables")
        .select("id, module_id")
        .in("module_id", Object.values(modIds));
      const tableIdsBySlug: Record<string, string[]> = {
        pf: [], wp: [], pakkal: [], dye: [], size: [], yarn: [],
      };
      for (const t of tables ?? []) {
        const slug = Object.entries(modIds).find(([, id]) => id === t.module_id)?.[0];
        if (slug && tableIdsBySlug[slug]) tableIdsBySlug[slug].push(t.id);
      }

      const allTableIds = Object.values(tableIdsBySlug).flat();
      const { data: rows } = await supabase
        .from("data_rows")
        .select("table_id, values")
        .in("table_id", allTableIds);

      const rowsBySlug: Record<string, AnyRow[]> = {
        pf: [], wp: [], pakkal: [], dye: [], size: [], yarn: [],
      };
      for (const r of rows ?? []) {
        const slug = Object.entries(tableIdsBySlug).find(([, ids]) => ids.includes(r.table_id))?.[0];
        if (slug) rowsBySlug[slug].push(r.values as AnyRow);
      }

      // Raw Yarn weighted average ₹/Kettu (uses In purchases; assumes rate is per Kettu)
      let yAmt = 0, yQty = 0;
      for (const r of rowsBySlug.yarn) {
        const qty = N(r.in_qty);
        const rate = N(r.rate);
        if (qty > 0 && rate > 0) {
          yAmt += qty * rate;
          yQty += qty;
        }
      }
      const rawYarnAvgPerKettu = yQty > 0 ? yAmt / yQty : 0;

      // Dye-module labour avg ₹/Kettu — split into Boiling vs Dyeing by main_category.
      // In-house only (exclude any Out-Source rows). Amount is line_total (qty × rate);
      // falls back to day1+day2+day3 for legacy rows.
      let boilAmt = 0, boilQty = 0;
      let dyeAmt = 0, dyeQty = 0;
      for (const r of rowsBySlug.dye) {
        if (String(r.out_type ?? "").trim().toLowerCase().includes("out")) continue;
        const qty = N(r.qty);
        if (qty <= 0) continue;
        const amt = N(r.line_total) || N(r.day1) + N(r.day2) + N(r.day3) || N(r.qty) * N(r.rate);
        if (amt <= 0) continue;
        const cat = String(r.main_category ?? "").trim().toLowerCase();
        if (cat.startsWith("boil")) {
          boilAmt += amt; boilQty += qty;
        } else if (cat.startsWith("dye") || cat.startsWith("dyi")) {
          dyeAmt += amt; dyeQty += qty;
        }
      }
      // Size labour avg ₹/Kettu — exclude outsource entirely
      let sizeAmt = 0, sizeQty = 0;
      for (const r of rowsBySlug.size) {
        const qty = N(r.qty);
        const inhouse = N(r.sizing1) + N(r.sizing2) + N(r.sizing3);
        if (qty > 0 && inhouse > 0) {
          sizeAmt += inhouse;
          sizeQty += qty;
        }
      }

      // Pakkal supplier rate per yarn (₹/metre) — weighted avg from Supplier entries.
      // Supports legacy top-level rows (weaver=yarn name, pakkal_meter, pakkal_amount)
      // and newer rows with per-yarn pakkal_sets [{yarn,count,meter,rate}].
      const pakkalRateByYarn = new Map<string, number>();
      {
        const amt = new Map<string, number>();
        const met = new Map<string, number>();
        const addSample = (yarn: string, amount: number, meter: number) => {
          const y = yarn.trim();
          if (!y || meter <= 0 || amount <= 0) return;
          amt.set(y, (amt.get(y) ?? 0) + amount);
          met.set(y, (met.get(y) ?? 0) + meter);
        };
        for (const r of rowsBySlug.pakkal) {
          if (String(r.entry_type ?? "").trim().toLowerCase() !== "supplier") continue;
          const sets = Array.isArray(r.pakkal_sets) ? (r.pakkal_sets as AnyRow[]) : [];
          if (sets.length > 0) {
            for (const s of sets) {
              const count = N(s?.count) || 1;
              const meter = N(s?.meter);
              const rate = N(s?.rate);
              addSample(String(s?.yarn ?? ""), count * rate, count * meter);
            }
          } else {
            addSample(String(r.weaver ?? ""), N(r.pakkal_amount), N(r.pakkal_meter));
          }
        }
        for (const [yarn, a] of amt) {
          const m = met.get(yarn) ?? 0;
          if (m > 0) pakkalRateByYarn.set(yarn, a / m);
        }
      }

      // Group PF rows into batches per design
      const byDesign = new Map<string, PfBatch[]>();
      let synthCounter = 0;
      for (const r of rowsBySlug.pf) {
        const design = String(r.design ?? "").trim();
        if (!design) continue;
        const bill = String(r.bill_no ?? "").trim();
        const pt = String(r.pt_no ?? "").trim();
        const key = bill || pt ? batchKey(bill, pt) : `__synth_${synthCounter++}`;
        const kettu = N(r.kettu);
        const kali = N(r.kali);
        const totalKali = N(r.total_kali) || kettu * 60 + kali;
        const pakkalRaw = Array.isArray(r.pakkal_details) ? r.pakkal_details : [];
        const pakkalDetails: PakkalEntry[] = pakkalRaw
          .map((p: AnyRow) => ({
            yarn: String(p?.yarn ?? "").trim(),
            count: N(p?.count) || 1,
            meter: N(p?.meter),
          }))
          .filter((p) => p.yarn || p.meter > 0);
        const batch: PfBatch = {
          key,
          design,
          date: String(r.date ?? "").slice(0, 10),
          bill_no: bill,
          pt_no: pt,
          kettu,
          kali,
          totalKali,
          sarees: N(r.sarees),
          bellu: N(r.bellu),
          end_date: String(r.end_date ?? "").slice(0, 10),
          paavuValue: N(r.rate_per_saree),
          pakkalDetails,
        };
        if (!byDesign.has(design)) byDesign.set(design, []);
        byDesign.get(design)!.push(batch);
      }
      // Sort batches per design: latest first (by date desc)
      for (const list of byDesign.values()) {
        list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
      }

      return {
        byDesign,
        rawYarnAvgPerKettu,
        boilAvgPerKettu: boilQty > 0 ? boilAmt / boilQty : 0,
        dyeAvgPerKettu: dyeQty > 0 ? dyeAmt / dyeQty : 0,
        sizeAvgPerKettu: sizeQty > 0 ? sizeAmt / sizeQty : 0,
        pakkalRateByYarn,
      };
    },
  });
}

function useCostSheets() {
  return useQuery({
    queryKey: ["cost_sheets"],
    queryFn: async () => {
      const { data, error } = await supabase.from("cost_sheets").select("*");
      if (error) throw error;
      return (data ?? []) as CostSheetRow[];
    },
  });
}

export function CostSheetView() {
  const search = useSearch({ strict: false }) as { design?: string };
  const selected = search?.design;

  if (selected) return <CostSheetDetail design={selected} />;
  return <CostSheetList />;
}

function pickDefaultBatch(batches: PfBatch[]): PfBatch | undefined {
  if (batches.length === 0) return undefined;
  const completed = batches.filter((b) => b.end_date);
  return (completed[0] ?? batches[0]);
}

function resolveBatch(batches: PfBatch[], key: string | null | undefined): PfBatch | undefined {
  if (key) {
    const hit = batches.find((b) => b.key === key);
    if (hit) return hit;
  }
  return pickDefaultBatch(batches);
}

function CostSheetList() {
  const navigate = useNavigate();
  const { data: agg, isLoading } = useAggregates();
  const { data: sheets = [] } = useCostSheets();
  const sheetMap = useMemo(() => new Map(sheets.map((s) => [s.design, s])), [sheets]);

  if (isLoading || !agg) return <div className="text-sm text-muted-foreground">Loading…</div>;

  const designs = Array.from(agg.byDesign.entries())
    .map(([design, batches]) => ({ design, batches }))
    .sort((a, b) => a.design.localeCompare(b.design));

  if (designs.length === 0) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        No designs found in Production Flow yet. Add a PF entry first to start costing.
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {designs.map(({ design, batches }) => {
        const sheet = sheetMap.get(design);
        const batch = resolveBatch(batches, sheet?.selected_batch_key);
        const calc = computeCost({ agg, sheet, batch });
        return (
          <Card
            key={design}
            className="cursor-pointer p-4 transition hover:shadow-md hover:ring-1 hover:ring-primary/30"
            onClick={() =>
              navigate({
                to: "/app/m/$slug",
                params: { slug: "cost" },
                search: { design } as never,
              })
            }
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-display text-lg font-semibold tracking-tight">{design}</h3>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {batches.length} paavu{batches.length !== 1 ? "s" : ""}
              </span>
            </div>
            {batch ? (
              <>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                  <Stat label="Kali" value={fmt0(batch.totalKali)} />
                  <Stat label="Sarees" value={fmt0(batch.sarees)} />
                  <Stat label="Bellu" value={fmt0(batch.bellu)} />
                </div>
                <div className="mt-3 border-t pt-3">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-muted-foreground">Cost / Saree</span>
                    <span className="font-display text-xl font-bold">
                      ₹{fmt(calc.costPerSaree)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between text-[11px] text-muted-foreground">
                    <span>Total (1 paavu)</span>
                    <span>₹{fmt(calc.totalCost)}</span>
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    Using batch: {batch.date || "—"} · Bill {batch.bill_no || "—"} · PT {batch.pt_no || "—"}
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-3 text-xs text-muted-foreground">No batch available</div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-muted/40 px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-wider opacity-70">{label}</div>
      <div className="text-sm font-semibold text-foreground">{value}</div>
    </div>
  );
}

function computeCost(args: {
  agg: Aggregates;
  sheet: CostSheetRow | undefined;
  batch: PfBatch | undefined;
}) {
  const { agg, sheet, batch } = args;
  const totalKali = batch?.totalKali ?? 0;
  const sarees = batch?.sarees ?? 0;

  const rawYarnAuto = agg.rawYarnAvgPerKettu;
  const raw = sheet?.raw_yarn_rate_override ?? rawYarnAuto;
  const boilMat = sheet?.boiling_material_rate_per_kettu ?? 0;
  const dyeMat = sheet?.dye_material_rate_per_kettu ?? 0;
  const sizeMat = sheet?.size_material_rate_per_kettu ?? 0;
  const boilRate = sheet?.boil_rate_override ?? agg.boilAvgPerKettu;
  const dyeRate = sheet?.dye_rate_override ?? agg.dyeAvgPerKettu;
  const sizeRate = sheet?.size_rate_override ?? agg.sizeAvgPerKettu;

  const yarnPerKettu = raw + boilMat + dyeMat + sizeMat + boilRate + dyeRate + sizeRate;
  const yarnPerKali = yarnPerKettu / 60;
  const yarnTotal = yarnPerKali * totalKali;

  const weaverAuto = batch?.paavuValue ?? 0;
  const pakkalManual = (sheet?.pakkal_manual_costs ?? {}) as Record<string, number>;
  const pakkalEntries = batch?.pakkalDetails ?? [];
  const pakkalAutoByIndex = pakkalEntries.map((e) => {
    const rate = agg.pakkalRateByYarn.get(e.yarn) ?? 0;
    return e.count * e.meter * rate;
  });
  const pakkalTotal = pakkalEntries.reduce((s, _e, i) => {
    const k = `${batch?.key}::${i}`;
    const override = pakkalManual[k];
    const v = override !== undefined && override !== null && Number.isFinite(Number(override))
      ? N(override)
      : pakkalAutoByIndex[i];
    return s + v;
  }, 0);
  const weaver = sheet?.weaver_charge_override ?? weaverAuto;
  const pakkal = pakkalTotal;

  const foldingEnabled = sheet?.folding_enabled ?? true;
  const foldingRate = sheet?.folding_rate_per_pc ?? 5;
  const folding = foldingEnabled ? sarees * foldingRate : 0;

  const transportRate = sheet?.transport ?? 0;
  const extraRate = sheet?.extra_charges ?? 0;
  const transport = transportRate * sarees;
  const extra = extraRate * sarees;

  const totalCost = yarnTotal + weaver + pakkal + folding + transport + extra;
  const costPerSaree = sarees > 0 ? totalCost / sarees : 0;

  return {
    rawYarnAuto,
    raw,
    boilRate,
    dyeRate,
    sizeRate,
    yarnPerKettu,
    yarnPerKali,
    yarnTotal,
    weaverAuto,
    pakkalAutoByIndex,
    weaver,
    pakkal,
    foldingEnabled,
    foldingRate,
    folding,
    transport,
    extra,
    totalCost,
    costPerSaree,
    totalKali,
    sarees,
  };
}

function CostSheetDetail({ design }: { design: string }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: agg } = useAggregates();
  const { data: sheets = [] } = useCostSheets();
  const existing = useMemo(() => sheets.find((s) => s.design === design), [sheets, design]);

  const [form, setForm] = useState<CostSheetRow>(() => existing ?? defaultSheet(design));

  useEffect(() => {
    if (existing) setForm(existing);
  }, [existing]);

  const saveMut = useMutation({
    mutationFn: async (row: CostSheetRow) => {
      const payload = { ...row, design };
      const { error } = await supabase
        .from("cost_sheets")
        .upsert(payload, { onConflict: "design" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Cost sheet saved");
      qc.invalidateQueries({ queryKey: ["cost_sheets"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!agg) return <div className="text-sm text-muted-foreground">Loading…</div>;

  const batches = agg.byDesign.get(design) ?? [];
  const batch = resolveBatch(batches, form.selected_batch_key);
  const calc = computeCost({ agg, sheet: form, batch });

  const margins: number[] = Array.isArray(form.margin_targets) && form.margin_targets.length > 0
    ? form.margin_targets
    : [15, 20, 25, 30];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            navigate({ to: "/app/m/$slug", params: { slug: "cost" }, search: {} as never })
          }
        >
          <ArrowLeft className="mr-1 h-4 w-4" /> All designs
        </Button>
        <div className="flex gap-2">
          {existing ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setForm(defaultSheet(design))}
            >
              <RotateCcw className="mr-1 h-4 w-4" /> Reset
            </Button>
          ) : null}
          <Button size="sm" onClick={() => saveMut.mutate(form)} disabled={saveMut.isPending}>
            <Save className="mr-1 h-4 w-4" /> Save
          </Button>
        </div>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Design</div>
            <h1 className="font-display text-2xl font-bold tracking-tight">{design}</h1>
          </div>
          <div className="min-w-[280px]">
            <Label className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Costing Paavu (single PF batch)
            </Label>
            {batches.length > 0 ? (
              <Select
                value={batch?.key ?? ""}
                onValueChange={(v) => setForm({ ...form, selected_batch_key: v })}
              >
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Select a batch" />
                </SelectTrigger>
                <SelectContent>
                  {batches.map((b) => (
                    <SelectItem key={b.key} value={b.key}>
                      {(b.date || "—")} · Bill {b.bill_no || "—"} · PT {b.pt_no || "—"} · {fmt0(b.totalKali)} kali · {fmt0(b.sarees)} sarees{b.end_date ? " ✓" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="text-xs text-muted-foreground">No PF batches for this design.</div>
            )}
          </div>
        </div>

        {batch ? (
          <div className="mb-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
            <Stat label="Kettu" value={fmt(batch.kettu)} />
            <Stat label="Kali" value={fmt0(batch.totalKali)} />
            <Stat label="Bellu" value={fmt0(batch.bellu)} />
            <Stat label="Sarees" value={fmt0(batch.sarees)} />
          </div>
        ) : null}

        {/* Yarn cost section */}
        <SectionTitle>Yarn cost (per Kettu → per Kali)</SectionTitle>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                <th className="py-2">Description</th>
                <th className="py-2 text-right">₹ / Kettu</th>
                <th className="py-2 text-right">₹ / Kali</th>
                <th className="py-2 pl-3">Source</th>
              </tr>
            </thead>
            <tbody className="[&>tr]:border-b">
              <RateRow
                label="Raw Yarn (material)"
                value={form.raw_yarn_rate_override ?? agg.rawYarnAvgPerKettu}
                onChange={(v) => setForm({ ...form, raw_yarn_rate_override: v })}
                source={form.raw_yarn_rate_override == null ? "Auto (avg of yarn purchases)" : "Manual override"}
                canReset={form.raw_yarn_rate_override != null}
                onReset={() => setForm({ ...form, raw_yarn_rate_override: null })}
              />
              <RateRow
                label="Boiling (material)"
                value={form.boiling_material_rate_per_kettu}
                onChange={(v) => setForm({ ...form, boiling_material_rate_per_kettu: v })}
                source="Manual"
              />
              <RateRow
                label="Dyeing (material)"
                value={form.dye_material_rate_per_kettu}
                onChange={(v) => setForm({ ...form, dye_material_rate_per_kettu: v })}
                source="Manual"
              />
              <RateRow
                label="Sizing (material)"
                value={form.size_material_rate_per_kettu}
                onChange={(v) => setForm({ ...form, size_material_rate_per_kettu: v })}
                source="Manual"
              />
              <RateRow
                label="Boiling (labour)"
                value={form.boil_rate_override ?? agg.boilAvgPerKettu}
                onChange={(v) => setForm({ ...form, boil_rate_override: v })}
                source={form.boil_rate_override == null ? "Auto (in-house avg, no outsource)" : "Manual override"}
                canReset={form.boil_rate_override != null}
                onReset={() => setForm({ ...form, boil_rate_override: null })}
              />
              <RateRow
                label="Dyeing (labour)"
                value={form.dye_rate_override ?? agg.dyeAvgPerKettu}
                onChange={(v) => setForm({ ...form, dye_rate_override: v })}
                source={form.dye_rate_override == null ? "Auto (in-house avg, no outsource)" : "Manual override"}
                canReset={form.dye_rate_override != null}
                onReset={() => setForm({ ...form, dye_rate_override: null })}
              />
              <RateRow
                label="Sizing (labour)"
                value={form.size_rate_override ?? agg.sizeAvgPerKettu}
                onChange={(v) => setForm({ ...form, size_rate_override: v })}
                source={form.size_rate_override == null ? "Auto (in-house avg, no outsource)" : "Manual override"}
                canReset={form.size_rate_override != null}
                onReset={() => setForm({ ...form, size_rate_override: null })}
              />
              <tr className="bg-muted/30 font-semibold">
                <td className="py-2">Yarn cost / Kali</td>
                <td className="py-2 text-right">₹{fmt(calc.yarnPerKettu)}</td>
                <td className="py-2 text-right">₹{fmt(calc.yarnPerKali)}</td>
                <td className="py-2 pl-3 text-xs text-muted-foreground">= Σ rates ÷ 60</td>
              </tr>
              <tr className="bg-primary/5 font-semibold">
                <td className="py-2">× Total Kali ({fmt0(calc.totalKali)})</td>
                <td className="py-2 text-right text-muted-foreground">—</td>
                <td className="py-2 text-right text-base">₹{fmt(calc.yarnTotal)}</td>
                <td className="py-2 pl-3 text-xs text-muted-foreground">From selected batch</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Other charges */}
        <SectionTitle className="mt-6">Other charges (for this paavu)</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <OverrideField
            label="Weaver Charge (PAVU VALUE from PF)"
            autoValue={calc.weaverAuto}
            autoLabel={`PF PAVU VALUE · Bill ${batch?.bill_no || "—"} / PT ${batch?.pt_no || "—"}`}
            override={form.weaver_charge_override}
            onChange={(v) => setForm({ ...form, weaver_charge_override: v })}
          />

          <Card className="p-3 sm:col-span-1">
            <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Pakkal Charge ({batch?.pakkalDetails.length ?? 0} entries)
            </Label>
            {batch && batch.pakkalDetails.length > 0 ? (
              <div className="space-y-2">
                {batch.pakkalDetails.map((p, i) => {
                  const k = `${batch.key}::${i}`;
                  const auto = calc.pakkalAutoByIndex[i] ?? 0;
                  const rate = agg.pakkalRateByYarn.get(p.yarn) ?? 0;
                  const overrideRaw = form.pakkal_manual_costs?.[k];
                  const hasOverride =
                    overrideRaw !== undefined && overrideRaw !== null && String(overrideRaw) !== "";
                  const shown = hasOverride ? N(overrideRaw) : auto;
                  return (
                    <div key={k} className="flex items-center gap-2 text-sm">
                      <div className="flex-1 truncate">
                        <span className="font-medium">{p.yarn || "—"}</span>
                        <span className="ml-1 text-xs text-muted-foreground">
                          {p.count}× {p.meter}m
                          {rate > 0 ? ` · ₹${fmt(rate)}/m` : " · no supplier rate"}
                        </span>
                      </div>
                      <span className="text-muted-foreground">₹</span>
                      <Input
                        type="number"
                        step="0.01"
                        value={hasOverride ? String(overrideRaw) : (auto ? auto.toFixed(2) : "")}
                        onChange={(e) => {
                          const next = { ...(form.pakkal_manual_costs ?? {}) };
                          if (e.target.value === "") delete next[k];
                          else next[k] = N(e.target.value);
                          setForm({ ...form, pakkal_manual_costs: next });
                        }}
                        className={`h-8 w-24 text-right ${hasOverride ? "" : "text-muted-foreground"}`}
                        placeholder="0"
                      />
                    </div>
                  );
                })}
                <div className="flex items-baseline justify-between border-t pt-2 text-sm font-semibold">
                  <span>Total Pakkal</span>
                  <span>₹{fmt(calc.pakkal)}</span>
                </div>
                <div className="text-[10px] text-muted-foreground">
                  Auto = supplier ₹/m × count × metre. Edit to override.
                </div>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                No pakkal entries on selected paavu.
              </div>
            )}
          </Card>


          <Card className="p-3">
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Folding Cost
              </Label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">Apply</span>
                <Switch
                  checked={form.folding_enabled}
                  onCheckedChange={(c) => setForm({ ...form, folding_enabled: c })}
                />
              </div>
            </div>
            {form.folding_enabled ? (
              <>
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">₹</span>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.folding_rate_per_pc}
                    onChange={(e) => setForm({ ...form, folding_rate_per_pc: N(e.target.value) })}
                    className="h-8 w-24"
                  />
                  <span className="text-xs text-muted-foreground">× {fmt0(calc.sarees)} pcs</span>
                </div>
                <div className="mt-2 text-right text-sm font-semibold">= ₹{fmt(calc.folding)}</div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">Not applicable</div>
            )}
          </Card>

          <Card className="p-3">
            <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Transport (₹ / saree)
            </Label>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">₹</span>
              <Input
                type="number"
                step="0.01"
                value={form.transport}
                onChange={(e) => setForm({ ...form, transport: N(e.target.value) })}
                className="h-8 w-24"
              />
              <span className="text-xs text-muted-foreground">× {fmt0(calc.sarees)} pcs</span>
            </div>
            <div className="mt-2 text-right text-sm font-semibold">= ₹{fmt(calc.transport)}</div>
          </Card>
          <Card className="p-3 sm:col-span-2">
            <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Extra Charges (₹ / saree)
            </Label>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">₹</span>
              <Input
                type="number"
                step="0.01"
                value={form.extra_charges}
                onChange={(e) => setForm({ ...form, extra_charges: N(e.target.value) })}
                className="h-8 w-24"
              />
              <span className="text-xs text-muted-foreground">× {fmt0(calc.sarees)} pcs</span>
            </div>
            <div className="mt-2 text-right text-sm font-semibold">= ₹{fmt(calc.extra)}</div>
          </Card>
        </div>

        {/* Totals */}
        <div className="mt-6 rounded-xl bg-gradient-to-br from-[#0f1b3d] to-[#1e3a5f] p-5 text-white">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/60">Total Cost (1 paavu)</div>
              <div className="font-display mt-1 text-3xl font-bold">₹{fmt(calc.totalCost)}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-white/60">Cost / Saree</div>
              <div className="font-display mt-1 text-3xl font-bold">₹{fmt(calc.costPerSaree)}</div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {margins.map((m) => (
              <div key={m} className="rounded-lg bg-white/10 p-3">
                <div className="text-[10px] uppercase tracking-wider text-white/60">+{m}% margin</div>
                <div className="font-display mt-1 text-xl font-bold">
                  ₹{fmt(calc.costPerSaree * (1 + m / 100))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}

function SectionTitle({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <h2 className={`mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground ${className}`}>
      {children}
    </h2>
  );
}

function RateRow(props: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  source: string;
  required?: boolean;
  canReset?: boolean;
  onReset?: () => void;
}) {
  const perKali = props.value / 60;
  return (
    <tr>
      <td className="py-2">
        {props.label}
        {props.required ? <span className="ml-1 text-destructive">*</span> : null}
      </td>
      <td className="py-2 text-right">
        <Input
          type="number"
          step="0.01"
          value={props.value || ""}
          onChange={(e) => props.onChange(N(e.target.value))}
          className="ml-auto h-8 w-28 text-right"
        />
      </td>
      <td className="py-2 text-right text-muted-foreground">{fmt(perKali)}</td>
      <td className="py-2 pl-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span>{props.source}</span>
          {props.canReset ? (
            <button
              type="button"
              onClick={props.onReset}
              className="text-[10px] font-semibold uppercase tracking-wider text-primary hover:underline"
            >
              reset
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function OverrideField(props: {
  label: string;
  autoValue: number;
  autoLabel: string;
  override: number | null;
  onChange: (v: number | null) => void;
}) {
  const value = props.override ?? props.autoValue;
  return (
    <Card className="p-3">
      <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {props.label}
      </Label>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">₹</span>
        <Input
          type="number"
          step="0.01"
          value={value}
          onChange={(e) => props.onChange(N(e.target.value))}
          className="h-8"
        />
        {props.override != null ? (
          <button
            type="button"
            onClick={() => props.onChange(null)}
            className="text-[10px] font-semibold uppercase tracking-wider text-primary hover:underline"
          >
            reset
          </button>
        ) : null}
      </div>
      <div className="mt-1 text-[10px] text-muted-foreground">
        {props.override == null ? `Auto · ${props.autoLabel}` : `Override · auto = ₹${fmt(props.autoValue)}`}
      </div>
    </Card>
  );
}

function defaultSheet(design: string): CostSheetRow {
  return {
    design,
    raw_yarn_rate_per_kettu: 0,
    raw_yarn_rate_override: null,
    boiling_material_rate_per_kettu: 0,
    dye_material_rate_per_kettu: 0,
    size_material_rate_per_kettu: 0,
    boil_rate_override: null,
    dye_rate_override: null,
    size_rate_override: null,
    weaver_charge_override: null,
    pakkal_charge_override: null,
    pakkal_manual_costs: {},
    folding_enabled: true,
    folding_rate_per_pc: 5,
    transport: 0,
    extra_charges: 0,
    margin_targets: [15, 20, 25, 30],
    selected_batch_key: null,
    notes: null,
  };
}
