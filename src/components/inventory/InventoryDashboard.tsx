import { useMemo, useState } from "react";
import { Package, Users, Layers, TrendingUp, TrendingDown, Boxes } from "lucide-react";
import type { Row } from "@/lib/formula";

type Props = { rows: Row[]; yarnRows?: Row[] };

type SourceFilter = "all" | "sarees" | "yarn";

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
function str(v: unknown): string {
  return v == null ? "" : String(v).trim();
}

type DesignAgg = {
  design: string;
  inQty: number;
  outQty: number;
  balance: number;
  weavers: Set<string>;
  stages: Set<string>;
};

type WeaverItem = {
  design: string;
  color: string;
  stage: string;
  qty: number;
  inQty: number;
  outQty: number;
};

// Palette per design — deterministic from name hash
const DESIGN_PALETTE = [
  { ring: "#1e3a5f", soft: "#e8edf3", grad: "from-[#1e3a5f] to-[#3b6fa0]" },
  { ring: "#7c3aed", soft: "#ede9fe", grad: "from-[#5b21b6] to-[#7c3aed]" },
  { ring: "#0d9488", soft: "#ccfbf1", grad: "from-[#0f766e] to-[#14b8a6]" },
  { ring: "#d97706", soft: "#fef3c7", grad: "from-[#b45309] to-[#f59e0b]" },
  { ring: "#be185d", soft: "#fce7f3", grad: "from-[#9d174d] to-[#ec4899]" },
  { ring: "#0369a1", soft: "#e0f2fe", grad: "from-[#075985] to-[#0ea5e9]" },
];
function paletteFor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return DESIGN_PALETTE[h % DESIGN_PALETTE.length];
}

export function InventoryDashboard({ rows, yarnRows = [] }: Props) {
  const [source, setSource] = useState<SourceFilter>("all");

  const sareeAgg = useMemo(() => {
    const byDesign = new Map<string, DesignAgg>();
    const byWeaver = new Map<string, WeaverItem[]>();
    let inSum = 0, outSum = 0;

    for (const r of rows) {
      const design = str(r.design) || "—";
      const weaver = str(r.weaver) || "—";
      const stage = str(r.stage) || "—";
      const color = str(r.color_item) || "—";
      const inQ = num(r.in_qty);
      const outQ = num(r.out_qty);
      const qty = num(r.qty);
      inSum += inQ; outSum += outQ;

      const d = byDesign.get(design) ?? {
        design, inQty: 0, outQty: 0, balance: 0,
        weavers: new Set<string>(), stages: new Set<string>(),
      };
      d.inQty += inQ; d.outQty += outQ;
      d.balance = d.inQty - d.outQty;
      if (weaver && weaver !== "—") d.weavers.add(weaver);
      if (stage && stage !== "—") d.stages.add(stage);
      byDesign.set(design, d);

      const list = byWeaver.get(weaver) ?? [];
      list.push({ design, color, stage, qty: qty || inQ - outQ, inQty: inQ, outQty: outQ });
      byWeaver.set(weaver, list);
    }

    return {
      byDesign: [...byDesign.values()].sort((a, b) => b.balance - a.balance),
      byWeaver: [...byWeaver.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      totals: { inSum, outSum, net: inSum - outSum, designs: byDesign.size, weavers: byWeaver.size },
    };
  }, [rows]);

  const yarnAgg = useMemo(() => {
    const byMill = new Map<string, { mill: string; inQty: number; outQty: number; balance: number; entries: number; lastDate: string }>();
    let inSum = 0, outSum = 0;
    for (const r of yarnRows) {
      const mill = str(r.mill) || "—";
      const inQ = num(r.in_qty);
      const outQ = num(r.out_qty);
      const date = str(r.date).slice(0, 10);
      inSum += inQ; outSum += outQ;
      const b = byMill.get(mill) ?? { mill, inQty: 0, outQty: 0, balance: 0, entries: 0, lastDate: "" };
      b.inQty += inQ; b.outQty += outQ; b.balance = b.inQty - b.outQty; b.entries += 1;
      if (date > b.lastDate) b.lastDate = date;
      byMill.set(mill, b);
    }
    return {
      byMill: [...byMill.values()].sort((a, b) => b.balance - a.balance),
      totals: { inSum, outSum, net: inSum - outSum, mills: byMill.size, entries: yarnRows.length },
    };
  }, [yarnRows]);

  const showSarees = source === "all" || source === "sarees";
  const showYarn = source === "all" || source === "yarn";
  const { byDesign, byWeaver, totals } = sareeAgg;

  const isEmpty =
    (source === "sarees" && rows.length === 0) ||
    (source === "yarn" && yarnRows.length === 0) ||
    (source === "all" && rows.length === 0 && yarnRows.length === 0);

  if (isEmpty) {
    return (
      <div className="erp-panel py-10 text-center text-sm text-muted-foreground">
        No inventory data yet for this source.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Source filter */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Show:
        </span>
        {([
          { k: "all", label: `All (${rows.length + yarnRows.length})` },
          { k: "sarees", label: `Sarees (${rows.length})` },
          { k: "yarn", label: `Raw Yarn (${yarnRows.length})` },
        ] as { k: SourceFilter; label: string }[]).map((opt) => (
          <button
            key={opt.k}
            type="button"
            onClick={() => setSource(opt.k)}
            className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
              source === opt.k
                ? "border-[#1e3a5f] bg-[#0f1b3d] text-white"
                : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Raw Yarn Stock — shown when yarn rows exist & filter allows */}
      {showYarn && yarnRows.length > 0 && (
        <section className="rounded-2xl border border-[#1e3a5f]/15 bg-card shadow-sm">
          <SectionHeader
            icon={<Boxes className="h-4 w-4" />}
            kicker="Y"
            title="Raw Yarn Stock (Live from Yarn module)"
            subtitle={`${yarnAgg.totals.mills} mill${yarnAgg.totals.mills === 1 ? "" : "s"} · ${yarnAgg.totals.entries} entries`}
            tone="teal"
          />
          <div className="grid grid-cols-2 gap-3 px-4 pt-3 sm:grid-cols-4">
            <MiniStat label="Total In" value={yarnAgg.totals.inSum} unit="Bundles" tone="emerald" />
            <MiniStat label="Total Out" value={yarnAgg.totals.outSum} unit="Bundles" tone="rose" />
            <MiniStat label="Net Balance" value={yarnAgg.totals.net} unit="Bundles" tone="indigo" />
            <MiniStat label="Mills" value={yarnAgg.totals.mills} unit="suppliers" tone="amber" />
          </div>
          <div className="overflow-x-auto p-4">
            <table className="erp-tbl w-full">
              <thead>
                <tr className="bg-muted/50 text-[11px] uppercase tracking-wider text-foreground">
                  <th className="p-3 text-left">Mill / Supplier</th>
                  <th className="p-3 text-right">In</th>
                  <th className="p-3 text-right">Out</th>
                  <th className="p-3 text-right">Balance</th>
                  <th className="p-3 text-right">Entries</th>
                  <th className="p-3 text-left">Last Entry</th>
                </tr>
              </thead>
              <tbody>
                {yarnAgg.byMill.map((m) => (
                  <tr key={m.mill} className="border-t border-[#eef1f6] hover:bg-muted/40">
                    <td className="p-3 font-semibold text-foreground">{m.mill}</td>
                    <td className="p-3 text-right tabular-nums font-semibold text-emerald-700">{m.inQty}</td>
                    <td className="p-3 text-right tabular-nums font-semibold text-rose-700">{m.outQty}</td>
                    <td className={`p-3 text-right tabular-nums font-bold ${m.balance < 0 ? "text-rose-700" : "text-foreground"}`}>{m.balance}</td>
                    <td className="p-3 text-right tabular-nums text-muted-foreground">{m.entries}</td>
                    <td className="p-3 text-foreground">{m.lastDate || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Sarees dashboard — only when filter allows */}
      {showSarees && rows.length > 0 && (
      <>

      {/* Dashboard header band */}
      <div className="relative overflow-hidden rounded-2xl border border-[#1e3a5f]/15 bg-gradient-to-br from-[#0f1b3d] via-[#15264a] to-[#1e3a5f] p-5 text-white shadow-sm">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9bb8d4]">
              Live · Auto-generated from inventory rows
            </div>
            <h2 className="font-display mt-0.5 text-2xl font-bold tracking-tight">
              Design Category Dashboard
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <HeaderStat icon={<TrendingUp className="h-3.5 w-3.5" />} label="Stock In" value={totals.inSum} accent="text-emerald-300" />
            <HeaderStat icon={<TrendingDown className="h-3.5 w-3.5" />} label="Stock Out" value={totals.outSum} accent="text-rose-300" />
            <HeaderStat icon={<Package className="h-3.5 w-3.5" />} label="Net Balance" value={totals.net} accent="text-[#9bb8d4]" />
            <HeaderStat icon={<Users className="h-3.5 w-3.5" />} label="Weavers" value={totals.weavers} accent="text-amber-300" />
          </div>
        </div>
      </div>

      {/* 1 + 3 side by side */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Stock by Design Category */}
        <section className="rounded-2xl border border-[#1e3a5f]/15 bg-card shadow-sm">
          <SectionHeader
            icon={<Layers className="h-4 w-4" />}
            kicker="01"
            title="Stock by Design Category"
            subtitle={`${totals.designs} categories tracked`}
            tone="indigo"
          />
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            {byDesign.map((d) => {
              const util = d.inQty > 0 ? Math.min(100, (d.outQty / d.inQty) * 100) : 0;
              const p = paletteFor(d.design);
              return (
                <div
                  key={d.design}
                  className="group relative overflow-hidden rounded-xl border border-[#1e3a5f]/10 bg-card p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div
                    className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r"
                    style={{ background: `linear-gradient(90deg, ${p.ring}, ${p.ring}99)` }}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display text-[15px] font-bold tracking-tight text-foreground">{d.design}</div>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                      style={{ background: p.ring }}
                    >
                      BAL {d.balance}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-md bg-emerald-50 px-2 py-1.5">
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-emerald-700">In</div>
                      <div className="text-sm font-bold tabular-nums text-emerald-800">{d.inQty}</div>
                    </div>
                    <div className="rounded-md bg-rose-50 px-2 py-1.5">
                      <div className="text-[9px] font-semibold uppercase tracking-wider text-rose-700">Out</div>
                      <div className="text-sm font-bold tabular-nums text-rose-800">{d.outQty}</div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="mb-0.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>Utilization</span><span>{util.toFixed(0)}%</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[#e8edf3]">
                      <div className="h-full rounded-full" style={{ width: `${util}%`, background: `linear-gradient(90deg, ${p.ring}, ${p.ring}aa)` }} />
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {[...d.weavers].slice(0, 3).map((w) => (
                      <span key={w} className="design-chip rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: p.soft, color: p.ring }}>{w}</span>
                    ))}
                    {d.weavers.size > 3 && <span className="text-[10px] text-muted-foreground">+{d.weavers.size - 3}</span>}
                    <span className="ml-auto text-[10px] text-muted-foreground">{d.stages.size} stage{d.stages.size === 1 ? "" : "s"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Weaver Stock Breakdown */}
        <section className="rounded-2xl border border-[#1e3a5f]/15 bg-gradient-to-br from-white to-[#fafbfd] shadow-sm">
          <SectionHeader
            icon={<Users className="h-4 w-4" />}
            kicker="02"
            title="Weaver Stock Breakdown"
            subtitle={`${totals.weavers} weavers holding stock`}
            tone="amber"
          />
          <div className="space-y-3 p-4">
            {byWeaver.map(([weaver, items]) => {
              const totalIn = items.reduce((s, i) => s + i.inQty, 0);
              const totalOut = items.reduce((s, i) => s + i.outQty, 0);
              const net = totalIn - totalOut;
              return (
                <div key={weaver} className="overflow-hidden rounded-xl border border-[#1e3a5f]/10 bg-card shadow-sm">
                  <div className="flex items-center justify-between gap-2 border-b border-border bg-gradient-to-r from-[#fef3c7]/60 to-transparent px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#b45309] to-[#f59e0b] text-[11px] font-bold text-white shadow-sm">
                        {weaver.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-display text-sm font-bold leading-tight text-foreground">{weaver}</div>
                        <div className="text-[10px] text-muted-foreground">{items.length} item{items.length === 1 ? "" : "s"}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-semibold">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">In {totalIn}</span>
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">Out {totalOut}</span>
                      <span className="rounded-full bg-[#0f1b3d] px-2 py-0.5 text-white">Net {net}</span>
                    </div>
                  </div>
                  <ul className="divide-y divide-[#f1f4f9]">
                    {items.map((it, i) => {
                      const p = paletteFor(it.design);
                      return (
                        <li key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-muted/40">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.ring }} />
                            <span className="font-semibold text-foreground">{it.design}</span>
                            <span className="text-muted-foreground">·</span>
                            <span className="truncate text-foreground">{it.color}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="tabular-nums font-bold text-foreground">{it.qty} pcs</span>
                            <span className="design-chip rounded-full border px-2 py-0.5 text-[10px] font-semibold" style={{ borderColor: `${p.ring}40`, color: p.ring, background: p.soft }}>{it.stage}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Detail table — full width below */}
      <section className="rounded-2xl border border-[#1e3a5f]/15 bg-card shadow-sm">
        <SectionHeader
          icon={<Package className="h-4 w-4" />}
          kicker="03"
          title="Design Detail Table"
          subtitle="Consolidated stock movement & utilization"
          tone="teal"
        />
        <div className="overflow-x-auto">
          <table className="erp-tbl w-full">
            <thead>
              <tr className="bg-muted/50 text-[11px] uppercase tracking-wider text-foreground">
                <th className="p-3 text-left">Design</th>
                <th className="p-3 text-right">Stock In</th>
                <th className="p-3 text-right">Stock Out</th>
                <th className="p-3 text-right">Balance</th>
                <th className="p-3 text-left">Weavers</th>
                <th className="p-3 text-left">Stages</th>
                <th className="p-3 text-right">Utilization %</th>
              </tr>
            </thead>
            <tbody>
              {byDesign.map((d) => {
                const util = d.inQty > 0 ? (d.outQty / d.inQty) * 100 : 0;
                const p = paletteFor(d.design);
                return (
                  <tr key={d.design} className="border-t border-[#eef1f6] transition hover:bg-muted/40">
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.ring }} />
                        <span className="font-semibold text-foreground">{d.design}</span>
                      </div>
                    </td>
                    <td className="p-3 text-right tabular-nums font-semibold text-emerald-700">{d.inQty}</td>
                    <td className="p-3 text-right tabular-nums font-semibold text-rose-700">{d.outQty}</td>
                    <td className="p-3 text-right tabular-nums font-bold text-foreground">{d.balance}</td>
                    <td className="p-3 text-foreground">{[...d.weavers].join(", ") || "—"}</td>
                    <td className="p-3 text-foreground">{[...d.stages].join(", ") || "—"}</td>
                    <td className="p-3 text-right tabular-nums">
                      <div className="inline-flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#e8edf3]">
                          <div className="h-full" style={{ width: `${Math.min(100, util)}%`, background: `linear-gradient(90deg, ${p.ring}, ${p.ring}aa)` }} />
                        </div>
                        <span className="w-10 text-right font-semibold text-foreground">{util.toFixed(0)}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      </>
      )}
    </div>
  );
}

function MiniStat({ label, value, unit, tone }: { label: string; value: number; unit: string; tone: "emerald" | "rose" | "indigo" | "amber" }) {
  const tones = {
    emerald: "border-emerald-200 bg-emerald-50 text-emerald-800",
    rose: "border-rose-200 bg-rose-50 text-rose-800",
    indigo: "border-[#1e3a5f]/20 bg-[#e8edf3] text-foreground",
    amber: "border-amber-200 bg-amber-50 text-amber-800",
  }[tone];
  return (
    <div className={`rounded-lg border px-3 py-2 ${tones}`}>
      <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">{label}</div>
      <div className="font-display text-lg font-bold tabular-nums">{value}</div>
      <div className="text-[10px] opacity-70">{unit}</div>
    </div>
  );
}


function HeaderStat({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: number; accent: string }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-sm">
      <div className={`flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider ${accent}`}>
        {icon}<span>{label}</span>
      </div>
      <div className="font-display mt-0.5 text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}

function SectionHeader({ icon, kicker, title, subtitle, tone }: { icon: React.ReactNode; kicker: string; title: string; subtitle: string; tone: "indigo" | "amber" | "teal" }) {
  const tones = {
    indigo: { bg: "from-[#1e3a5f] to-[#3b6fa0]", soft: "bg-[#e8edf3] text-foreground" },
    amber: { bg: "from-[#b45309] to-[#f59e0b]", soft: "bg-amber-50 text-amber-800" },
    teal: { bg: "from-[#0f766e] to-[#14b8a6]", soft: "bg-teal-50 text-teal-800" },
  }[tone];
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#eef1f6] px-4 py-3">
      <div className="flex items-center gap-3">
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${tones.bg} text-white shadow-sm`}>
          {icon}
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Section {kicker}</div>
          <div className="font-display text-base font-bold leading-tight text-foreground">{title}</div>
        </div>
      </div>
      <span className={`hidden rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider sm:inline ${tones.soft}`}>
        {subtitle}
      </span>
    </div>
  );
}
