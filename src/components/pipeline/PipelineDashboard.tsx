import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { ArrowRight, Package, Droplets, Layers, Boxes, Activity, CheckCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Row = Record<string, unknown>;

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}
function str(v: unknown): string {
  return v == null ? "" : String(v);
}

async function fetchRows(slug: string): Promise<Row[]> {
  const { data: mod } = await supabase.from("modules").select("id").eq("slug", slug).maybeSingle();
  if (!mod) return [];
  const { data: tbls } = await supabase.from("module_tables").select("id").eq("module_id", mod.id);
  const ids = (tbls ?? []).map((t) => t.id);
  if (ids.length === 0) return [];
  const { data: rows } = await supabase.from("data_rows").select("values").in("table_id", ids);
  return (rows ?? []).map((r) => (r.values as Row) ?? {});
}

export function PipelineDashboard() {
  const yarn = useQuery({ queryKey: ["pipe", "yarn"], queryFn: () => fetchRows("yarn") });
  const dye = useQuery({ queryKey: ["pipe", "dye"], queryFn: () => fetchRows("dye") });
  const size = useQuery({ queryKey: ["pipe", "size"], queryFn: () => fetchRows("size") });
  const pf = useQuery({ queryKey: ["pipe", "pf"], queryFn: () => fetchRows("pf") });
  const inv = useQuery({ queryKey: ["pipe", "inv"], queryFn: () => fetchRows("inv") });

  const loading = yarn.isLoading || dye.isLoading || size.isLoading || pf.isLoading || inv.isLoading;

  const computed = useMemo(() => {
    const yRows = yarn.data ?? [];
    const dRows = dye.data ?? [];
    const sRows = size.data ?? [];
    const pRows = pf.data ?? [];
    const iRows = inv.data ?? [];

    // RAW YARN
    const yarnIn = yRows.reduce((a, r) => a + num(r.in_qty), 0);
    const yarnOut = yRows.reduce((a, r) => a + num(r.out_qty), 0);
    const yarnInh = yRows.filter((r) => str(r.out_type) === "In-House").reduce((a, r) => a + num(r.out_qty), 0);
    const yarnOth = yRows.filter((r) => str(r.out_type) === "Out-Source").reduce((a, r) => a + num(r.out_qty), 0);
    const yarnBalance = yarnIn - yarnOut;
    const yarnUtil = yarnIn > 0 ? Math.round((yarnOut / yarnIn) * 100) : 0;

    // DYING
    const dyeDone = dRows.filter((r) => r.day1 && r.day2 && r.day3);
    const dyeProgress = dRows.filter((r) => (r.day1 || r.day2) && !(r.day1 && r.day2 && r.day3));
    const dyeFinished = dRows.reduce((a, r) => a + num(r.finished), 0);
    const matchCount = dRows.filter((r) => str(r.remarks) === "Match").length;
    const totalDyeWithRemark = dRows.filter((r) => !!r.remarks).length;
    const matchPct = totalDyeWithRemark > 0 ? Math.round((matchCount / totalDyeWithRemark) * 100) : 0;
    const dyeInh = dRows.filter((r) => str(r.out_type) === "In-House").length;
    const dyeOth = dRows.filter((r) => str(r.out_type) === "Out-Source").length;
    const dyeBatches = dyeDone.length;

    // SIZING
    const sizeFinished = sRows.filter((r) => r.finished);
    const sizeProgress = sRows.filter((r) => (r.sizing1 || r.sizing2) && !r.finished);
    const sizeBatches = sizeFinished.length;
    const strongCount = sRows.filter((r) => str(r.remarks) === "Strong").length;
    const sizeWithRemark = sRows.filter((r) => !!r.remarks).length;
    const strongPct = sizeWithRemark > 0 ? Math.round((strongCount / sizeWithRemark) * 100) : 0;
    const sizeInh = sRows.filter((r) => str(r.source) === "In-House").length;
    const sizeOth = sRows.filter((r) => str(r.source) === "Out-Source").length;
    const sizingQty = sRows.reduce((a, r) => a + num(r.qty), 0);

    // INVENTORY
    const invIn = iRows.reduce((a, r) => a + num(r.in_qty), 0);
    const invOut = iRows.reduce((a, r) => a + num(r.out_qty), 0);
    const invBalance = invIn - invOut;
    const invStockPct = invIn > 0 ? Math.round((invBalance / invIn) * 100) : 0;
    const designs = new Set(iRows.map((r) => str(r.design)).filter(Boolean));
    const weavers = new Set(iRows.map((r) => str(r.weaver)).filter(Boolean));

    // PROD FLOW
    const pfTotal = pRows.length;
    const pfCompleted = pRows.filter((r) => r.end_date).length;
    const pfInProgress = pRows.filter((r) => r.start_date && !r.end_date).length;
    const pfNotStarted = pRows.filter((r) => !r.start_date).length;
    const pfYellow = pRows.filter((r) => !!r.bill_no).length;

    // READY FOR WEAVING — synthesize from inventory balance per design/colour
    const colourMap = new Map<string, { qty: number; designs: Set<string> }>();
    for (const r of iRows) {
      const c = str(r.color_item).trim();
      if (!c) continue;
      const bal = num(r.in_qty) - num(r.out_qty);
      const cur = colourMap.get(c) ?? { qty: 0, designs: new Set() };
      cur.qty += bal;
      if (r.design) cur.designs.add(str(r.design));
      colourMap.set(c, cur);
    }
    const colourBreakdown = Array.from(colourMap.entries())
      .map(([colour, v]) => ({ colour, qty: v.qty, designs: v.designs.size }))
      .sort((a, b) => b.qty - a.qty);
    const readyTotal = colourBreakdown.reduce((a, c) => a + c.qty, 0);

    // STAGE YIELD
    const stages = [
      { label: "Yarn → Dying", from: yarnOut, to: dyeFinished, fromUnit: "bundles out", toUnit: "ketta dyed" },
      { label: "Dying → Sizing", from: dyeFinished, to: sizingQty, fromUnit: "ketta", toUnit: "pcs sized" },
      { label: "Sizing → Inventory", from: sizingQty, to: invIn, fromUnit: "pcs sized", toUnit: "pcs in stock" },
      { label: "Inventory → Production", from: invBalance, to: pfTotal, fromUnit: "pcs ready", toUnit: "orders started" },
    ];

    return {
      raw: { in: yarnIn, balance: yarnBalance, inh: yarnInh, oth: yarnOth, util: yarnUtil, toDying: yarnOut },
      dye: { batches: dyeBatches, progress: dyeProgress.length, matchPct, inh: dyeInh, oth: dyeOth, finished: dyeFinished },
      size: { batches: sizeBatches, progress: sizeProgress.length, strongPct, inh: sizeInh, oth: sizeOth, qty: sizingQty },
      inv: { in: invIn, out: invOut, balance: invBalance, designs: designs.size, weavers: weavers.size, stockPct: invStockPct },
      pf: { total: pfTotal, completed: pfCompleted, progress: pfInProgress, notStarted: pfNotStarted, yellow: pfYellow },
      ready: { total: readyTotal, colours: colourBreakdown },
      stages,
    };
  }, [yarn.data, dye.data, size.data, pf.data, inv.data]);

  if (loading) {
    return <div className="erp-panel p-8 text-center text-sm text-muted-foreground">Loading pipeline…</div>;
  }

  const cards = [
    {
      icon: Package,
      title: "Raw Yarn",
      big: computed.raw.in,
      bigUnit: "Bundles",
      lines: [
        { l: "→ Dying", v: computed.raw.toDying },
        { l: "Balance", v: computed.raw.balance },
        { l: "INH", v: computed.raw.inh },
        { l: "OTH", v: computed.raw.oth },
      ],
      bar: computed.raw.util,
      barLabel: `${computed.raw.util}% utilised`,
      accent: "#3b6fa0",
    },
    {
      icon: Droplets,
      title: "Dying Unit",
      big: computed.dye.batches,
      bigUnit: "Batches",
      lines: [
        { l: "In Progress", v: `${computed.dye.progress} batches` },
        { l: "Match %", v: `${computed.dye.matchPct}%` },
        { l: "INH", v: computed.dye.inh },
        { l: "OTH", v: computed.dye.oth },
      ],
      bar: computed.dye.matchPct,
      barLabel: `${computed.dye.matchPct}% match`,
      accent: "#7c5cd1",
    },
    {
      icon: Layers,
      title: "Sizing Unit",
      big: computed.size.batches,
      bigUnit: "Batches Done",
      lines: [
        { l: "In Progress", v: `${computed.size.progress} batches` },
        { l: "Strong %", v: `${computed.size.strongPct}%` },
        { l: "INH", v: computed.size.inh },
        { l: "OTH", v: computed.size.oth },
      ],
      bar: computed.size.strongPct,
      barLabel: `${computed.size.strongPct}% strong`,
      accent: "#c98a3a",
    },
    {
      icon: Boxes,
      title: "Inventory",
      big: computed.inv.balance,
      bigUnit: "Net Pcs",
      lines: [
        { l: "Stock In", v: `${computed.inv.in} Pcs` },
        { l: "Stock Out", v: `${computed.inv.out} Pcs` },
        { l: "Designs", v: computed.inv.designs },
        { l: "Weavers", v: computed.inv.weavers },
      ],
      bar: Math.max(0, Math.min(100, computed.inv.stockPct)),
      barLabel: `${computed.inv.stockPct}% in stock`,
      accent: "#0f6e56",
    },
    {
      icon: Activity,
      title: "Prod. Flow",
      big: computed.pf.completed,
      bigUnit: "Completed",
      lines: [
        { l: "In Progress", v: computed.pf.progress },
        { l: "Yellow List", v: `${computed.pf.yellow} orders`, dot: "#f5b800" },
        { l: "Not Started", v: computed.pf.notStarted },
        { l: "Total", v: computed.pf.total },
      ],
      bar: computed.pf.total > 0 ? Math.round((computed.pf.completed / computed.pf.total) * 100) : 0,
      barLabel: `${computed.pf.total > 0 ? Math.round((computed.pf.completed / computed.pf.total) * 100) : 0}% done`,
      accent: "#1e3a5f",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Pipeline header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
            Auto-Generated · Read-Only
          </div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Stock Pipeline
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Live flow synthesized from Raw Yarn, Dying, Sizing, Inventory and Production modules.
          </p>
        </div>
        <div className="erp-pill bg-emerald-50 text-emerald-700">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Live sync
        </div>
      </div>

      {/* Stage flow cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((c, idx) => {
          const Icon = c.icon;
          return (
            <div key={c.title} className="relative">
              <div
                className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{ background: `linear-gradient(90deg, ${c.accent}, color-mix(in oklab, ${c.accent} 50%, #0f1b3d))` }}
                />
                <div className="flex items-center justify-between">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                    style={{ background: c.accent }}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    Stage {idx + 1}
                  </div>
                </div>
                <div className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
                  {c.title}
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <div className="font-display text-3xl font-bold tabular-nums text-foreground">
                    {c.big}
                  </div>
                  <div className="text-[10px] font-medium text-muted-foreground">{c.bigUnit}</div>
                </div>

                <div className="mt-3 space-y-1.5">
                  {c.lines.map((l) => {
                    const dot = (l as { dot?: string }).dot;
                    return (
                      <div key={l.l} className="flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1 text-muted-foreground">
                          {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}
                          {l.l}
                        </span>
                        <span className="font-semibold tabular-nums text-foreground">{l.v}</span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e8edf3]">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(0, Math.min(100, c.bar))}%`, background: c.accent }}
                    />
                  </div>
                  <div className="mt-1 text-right text-[10px] font-medium text-muted-foreground">{c.barLabel}</div>
                </div>
              </div>
              {/* connector arrow */}
              {idx < cards.length - 1 && (
                <div className="pointer-events-none absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 xl:block">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-card shadow ring-1 ring-[#e8edf3]">
                    <ArrowRight className="h-3 w-3 text-primary" />
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Final destination */}
        <div className="relative xl:col-span-6">
          <div className="overflow-hidden rounded-2xl border border-[#c9a84c]/40 bg-gradient-to-br from-[#fff8e6] via-[#fdf2cc] to-[#fbe9a8] p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#c9a84c] text-white shadow">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a5a14]">
                    Ready for Weaving
                  </div>
                  <div className="font-display text-3xl font-bold tabular-nums text-[#5a3f0a]">
                    {computed.ready.total} <span className="text-sm font-medium text-[#7a5a14]">Total Pcs (Net)</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px]">
                <Stat label="Overall Yield" value={`${computed.inv.in > 0 ? Math.round((computed.ready.total / computed.inv.in) * 100) : 0}%`} />
                <Divider />
                <Stat label="Active Orders" value={computed.pf.progress} />
                <Divider />
                <Stat label="Designs in Stock" value={computed.inv.designs} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Colour-wise breakdown */}
      <div className="erp-panel overflow-hidden">
        <div className="erp-panel-header">
          <div className="erp-panel-title">Colour-Wise Ready for Weaving</div>
          <span className="erp-pill bg-[#e8edf3] text-foreground">{computed.ready.colours.length} colours</span>
        </div>
        {computed.ready.colours.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-muted-foreground">No inventory data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="erp-tbl">
              <thead>
                <tr>
                  <th>Colour</th>
                  <th className="text-right">Designs</th>
                  <th className="text-right">Net Pcs</th>
                  <th>Share</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {computed.ready.colours.map((c) => {
                  const share = computed.ready.total > 0 ? (c.qty / computed.ready.total) * 100 : 0;
                  return (
                    <tr key={c.colour}>
                      <td>
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-full ring-1 ring-black/10" style={{ background: colourSwatch(c.colour) }} />
                          <span className="font-semibold text-foreground">{c.colour}</span>
                        </div>
                      </td>
                      <td className="text-right tabular-nums">{c.designs}</td>
                      <td className="text-right font-semibold tabular-nums text-foreground">{c.qty}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#e8edf3]">
                            <div className="h-full rounded-full bg-gradient-to-r from-[#3b6fa0] to-[#1e3a5f]" style={{ width: `${share}%` }} />
                          </div>
                          <span className="w-10 text-right text-[10px] text-muted-foreground tabular-nums">{share.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="text-right">
                        <span
                          className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                          style={{
                            background: c.qty > 0 ? "#E6F4EF" : "#FBE7E7",
                            color: c.qty > 0 ? "#0F6E56" : "#A32D2D",
                          }}
                        >
                          {c.qty > 0 ? "Ready" : "Empty"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stage-wise yield */}
      <div className="erp-panel overflow-hidden p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Stage-Wise Yield</div>
            <div className="font-display text-base font-bold text-foreground">Conversion across the line</div>
          </div>
        </div>
        <div className="space-y-3">
          {computed.stages.map((s) => {
            const pct = s.from > 0 ? Math.round((s.to / s.from) * 100) : 0;
            const tone = pct >= 90 ? "#0F6E56" : pct >= 60 ? "#c98a3a" : "#A32D2D";
            return (
              <div key={s.label} className="grid grid-cols-12 items-center gap-3 rounded-lg border border-border bg-muted/40 px-3 py-2.5">
                <div className="col-span-12 text-[12px] font-semibold text-foreground sm:col-span-3">{s.label}</div>
                <div className="col-span-8 sm:col-span-7">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e8edf3]">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: tone }} />
                  </div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    {s.from} {s.fromUnit} → {s.to} {s.toUnit}
                  </div>
                </div>
                <div className="col-span-4 text-right font-display text-lg font-bold tabular-nums sm:col-span-2" style={{ color: tone }}>
                  {pct}%
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <div className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#7a5a14]">{label}</div>
      <div className="font-display text-lg font-bold tabular-nums text-[#5a3f0a]">{value}</div>
    </div>
  );
}
function Divider() {
  return <div className="hidden h-7 w-px bg-[#c9a84c]/40 sm:block" />;
}

function colourSwatch(c: string): string {
  const k = c.toLowerCase();
  const map: Record<string, string> = {
    red: "#dc2626", green: "#16a34a", blue: "#2563eb", yellow: "#facc15",
    black: "#111827", white: "#f3f4f6", pink: "#ec4899", orange: "#f97316",
    purple: "#7c3aed", brown: "#92400e", grey: "#6b7280", gray: "#6b7280",
    maroon: "#7f1d1d", gold: "#c9a84c", silver: "#cbd5e1", navy: "#0f1b3d",
  };
  return map[k] ?? "#94a3b8";
}
