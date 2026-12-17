import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  LineChart, Line, PieChart, Pie, Cell, Legend, RadialBarChart, RadialBar,
  Area, AreaChart,
} from "recharts";
import {
  AlertTriangle, TrendingUp, Package, Boxes, Droplets, Layers, Activity,
  CircleDollarSign, CheckCircle2, Clock, Users, Palette, Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Row = Record<string, unknown>;

const num = (v: unknown): number => {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown): string => (v == null ? "" : String(v));
const inr = (n: number): string =>
  n >= 1000 ? `₹${(n / 1000).toFixed(1)}K` : `₹${Math.round(n)}`;

async function fetchRows(slug: string): Promise<Row[]> {
  const { data: mod } = await supabase.from("modules").select("id").eq("slug", slug).maybeSingle();
  if (!mod) return [];
  const { data: tbls } = await supabase.from("module_tables").select("id").eq("module_id", mod.id);
  const ids = (tbls ?? []).map((t) => t.id);
  if (ids.length === 0) return [];
  const { data: rows } = await supabase.from("data_rows").select("values").in("table_id", ids);
  return (rows ?? []).map((r) => (r.values as Row) ?? {});
}

const NAVY = "#0f1b3d";
const STEEL = "#3b6fa0";
const GOLD = "#c9a84c";
const EMERALD = "#0F6E56";
const RED = "#A32D2D";
const AMBER = "#c98a3a";
const VIOLET = "#7c5cd1";

/* ---------- Animated count-up ---------- */
function CountUp({ value, format }: { value: number; format?: (n: number) => string }) {
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { stiffness: 60, damping: 18, mass: 0.6 });
  const display = useTransform(spring, (latest) =>
    format ? format(latest) : Math.round(latest).toLocaleString(),
  );
  useEffect(() => { mv.set(value); }, [value, mv]);
  return <motion.span>{display}</motion.span>;
}

/* ---------- Motion presets ---------- */
const EASE = [0.22, 1, 0.36, 1] as const;
const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
} as const;
const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
};

export function OwnerDashboard() {
  const yarn = useQuery({ queryKey: ["dash", "yarn"], queryFn: () => fetchRows("yarn") });
  const dye = useQuery({ queryKey: ["dash", "dye"], queryFn: () => fetchRows("dye") });
  const size = useQuery({ queryKey: ["dash", "size"], queryFn: () => fetchRows("size") });
  const pf = useQuery({ queryKey: ["dash", "pf"], queryFn: () => fetchRows("pf") });
  const inv = useQuery({ queryKey: ["dash", "inv"], queryFn: () => fetchRows("inv") });
  const wp = useQuery({ queryKey: ["dash", "wp"], queryFn: () => fetchRows("wp") });

  const loading = [yarn, dye, size, pf, inv, wp].some((q) => q.isLoading);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const m = useMemo(() => {
    const yR = yarn.data ?? [], dR = dye.data ?? [], sR = size.data ?? [];
    const pR = pf.data ?? [], iR = inv.data ?? [], wR = wp.data ?? [];

    const yarnIn = yR.reduce((a, r) => a + num(r.in_qty), 0);
    const yarnOut = yR.reduce((a, r) => a + num(r.out_qty), 0);
    const yarnBalance = yarnIn - yarnOut;
    const yarnInh = yR.filter((r) => str(r.out_type) === "In-House").reduce((a, r) => a + num(r.out_qty), 0);
    const yarnOth = yR.filter((r) => str(r.out_type) === "Out-Source").reduce((a, r) => a + num(r.out_qty), 0);

    const dyeDone = dR.filter((r) => r.day1 && r.day2 && r.day3).length;
    const dyeProgress = dR.filter((r) => (r.day1 || r.day2) && !(r.day1 && r.day2 && r.day3)).length;
    const dyeTotal = dR.length;
    const dyeMatch = dR.filter((r) => str(r.remarks) === "Match").length;
    const dyeRem = dR.filter((r) => !!r.remarks).length;
    const matchPct = dyeRem ? Math.round((dyeMatch / dyeRem) * 100) : 0;

    const sizeDone = sR.filter((r) => r.finished).length;
    const sizeProgress = sR.filter((r) => (r.sizing1 || r.sizing2) && !r.finished).length;
    const sizeTotal = sR.length;
    const sizeStrong = sR.filter((r) => str(r.remarks) === "Strong").length;
    const sizeWeak = sR.filter((r) => str(r.remarks) === "Weak").length;
    const sizeRem = sR.filter((r) => !!r.remarks).length;
    const strongPct = sizeRem ? Math.round((sizeStrong / sizeRem) * 100) : 0;
    const sizeQty = sR.reduce((a, r) => a + num(r.qty), 0);

    const invIn = iR.reduce((a, r) => a + num(r.in_qty), 0);
    const invOut = iR.reduce((a, r) => a + num(r.out_qty), 0);
    const invBalance = invIn - invOut;
    const designs = new Set(iR.map((r) => str(r.design)).filter(Boolean));
    const weavers = new Set(iR.map((r) => str(r.weaver)).filter(Boolean));

    const pfTotal = pR.length;
    const pfCompleted = pR.filter((r) => r.end_date).length;
    const pfProgress = pR.filter((r) => r.start_date && !r.end_date).length;
    const pfYellow = pR.filter((r) => !!r.bill_no).length;
    const pfCompletion = pfTotal ? Math.round((pfCompleted / pfTotal) * 100) : 0;

    const wpDue = wR.reduce((a, r) => a + num(r.amount), 0);
    const wpPaid = wR.reduce((a, r) => a + num(r.paid), 0);
    const wpAdv = wR.reduce((a, r) => a + num(r.advance), 0);
    const wpBal = wpDue - wpAdv - wpPaid;

    const weaverMap = new Map<string, { due: number; paid: number; balance: number }>();
    for (const r of wR) {
      const w = str(r.weaver).trim();
      if (!w) continue;
      const c = weaverMap.get(w) ?? { due: 0, paid: 0, balance: 0 };
      const due = num(r.amount);
      const adv = num(r.advance);
      const pd = num(r.paid);
      c.due += due; c.paid += pd; c.balance += due - adv - pd;
      weaverMap.set(w, c);
    }
    const weaverPay = Array.from(weaverMap.entries()).map(([name, v]) => ({ name, ...v })).sort((a,b) => b.balance - a.balance).slice(0, 8);

    const colMap = new Map<string, { qty: number; weak: number }>();
    for (const r of iR) {
      const c = str(r.color_item).trim(); if (!c) continue;
      const bal = num(r.in_qty) - num(r.out_qty);
      const cur = colMap.get(c) ?? { qty: 0, weak: 0 };
      cur.qty += bal; colMap.set(c, cur);
    }
    for (const r of sR) {
      if (str(r.remarks) !== "Weak") continue;
      const c = str(r.colour).trim(); if (!c) continue;
      const cur = colMap.get(c) ?? { qty: 0, weak: 0 };
      cur.weak += num(r.qty); colMap.set(c, cur);
    }
    const colours = Array.from(colMap.entries()).map(([name, v]) => ({ name, ...v })).sort((a,b) => b.qty - a.qty);

    const designMap = new Map<string, number>();
    for (const r of iR) {
      const d = str(r.design).trim(); if (!d) continue;
      designMap.set(d, (designMap.get(d) ?? 0) + (num(r.in_qty) - num(r.out_qty)));
    }
    const byDesign = Array.from(designMap.entries()).map(([name, qty]) => ({ name, qty })).sort((a,b)=>b.qty-a.qty).slice(0, 8);

    const dailyMap = new Map<string, { date: string; yarn: number; dyed: number; sized: number; inv: number }>();
    const bump = (date: string, key: "yarn" | "dyed" | "sized" | "inv", v: number) => {
      const d = date.slice(0, 10); if (!d) return;
      const cur = dailyMap.get(d) ?? { date: d, yarn: 0, dyed: 0, sized: 0, inv: 0 };
      cur[key] += v; dailyMap.set(d, cur);
    };
    for (const r of yR) bump(str(r.date), "yarn", num(r.in_qty));
    for (const r of dR) if (r.day3) bump(str(r.date), "dyed", num(r.finished) || 1);
    for (const r of sR) if (r.finished) bump(str(r.date), "sized", num(r.qty) || 1);
    for (const r of iR) bump(str(r.date), "inv", num(r.in_qty));
    const trend = Array.from(dailyMap.values()).sort((a,b) => a.date.localeCompare(b.date)).slice(-10);

    const pipeline = [
      { label: "Raw Yarn", done: yR.filter(r => r.in_qty).length, total: Math.max(yR.length, 1) },
      { label: "Dying Unit", done: dyeDone, total: Math.max(dyeTotal, 1) },
      { label: "Sizing Unit", done: sizeDone, total: Math.max(sizeTotal, 1) },
      { label: "Inventory", done: iR.filter(r => num(r.in_qty) > 0).length, total: Math.max(iR.length, 1) },
      { label: "Production Flow", done: pfCompleted, total: Math.max(pfTotal, 1) },
    ];

    const alerts: { type: "danger" | "warn" | "info"; title: string; sub: string }[] = [];
    if (yarnBalance < 50) alerts.push({ type: "warn", title: "Low yarn balance", sub: `Only ${yarnBalance} bundles remain in stock` });
    if (wpBal > 0) alerts.push({ type: "danger", title: "Outstanding weaver pay", sub: `${inr(wpBal)} pending across ${weaverPay.filter(w=>w.balance>0).length} weaver(s)` });
    if (sizeWeak > 0) alerts.push({ type: "warn", title: `${sizeWeak} weak sizing batch${sizeWeak===1?"":"es"}`, sub: "Review sizing quality on flagged rows" });
    if (pfYellow > 0) alerts.push({ type: "info", title: `${pfYellow} order(s) on Yellow List`, sub: "Bill numbers assigned, ready to dispatch" });
    if (pfProgress > 0) alerts.push({ type: "info", title: `${pfProgress} order(s) in production`, sub: "Active weaving in progress" });
    if (alerts.length === 0) alerts.push({ type: "info", title: "All systems green", sub: "No critical issues detected" });

    const overallYield = yarnIn ? Math.round((invBalance / yarnIn) * 100) : 0;

    return {
      kpis: {
        yarnBalance, invBalance, dyeProgress, sizeProgress, pfProgress, pfYellow,
        readyForWeaving: invBalance, wpBal, weavers: weavers.size, designs: designs.size,
      },
      pipeline,
      source: { inh: yarnInh, oth: yarnOth, total: yarnInh + yarnOth },
      quality: { matchPct, strongPct, pfCompletion, overallYield, sizeWeak },
      colours, weaverPay, byDesign, trend, alerts,
      totals: { wpDue, wpPaid, wpAdv, wpBal, sizeQty, invIn, invOut },
    };
  }, [yarn.data, dye.data, size.data, pf.data, inv.data, wp.data]);

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-[110px] animate-pulse rounded-xl bg-gradient-to-br from-[#f1f5fa] to-[#e8edf3]" />
        ))}
      </div>
    );
  }

  const kpiCards = [
    { label: "Yarn Balance", value: m.kpis.yarnBalance, unit: "Bundles", icon: Package, accent: STEEL },
    { label: "Inventory Net", value: m.kpis.invBalance, unit: "Pcs", icon: Boxes, accent: EMERALD },
    { label: "Dying Active", value: m.kpis.dyeProgress, unit: "Batches", icon: Droplets, accent: VIOLET },
    { label: "Sizing Active", value: m.kpis.sizeProgress, unit: "Batches", icon: Layers, accent: AMBER },
    { label: "Prod. Active", value: m.kpis.pfProgress, unit: "Orders", icon: Activity, accent: NAVY },
    { label: "Yellow List", value: m.kpis.pfYellow, unit: "With Bill", icon: AlertTriangle, accent: GOLD },
    { label: "Ready for Weaving", value: m.kpis.readyForWeaving, unit: "Pcs (Net)", icon: CheckCircle2, accent: EMERALD },
    { label: "Weaver Pay Due", value: m.kpis.wpBal, unit: "Outstanding", icon: CircleDollarSign, accent: RED, danger: m.kpis.wpBal > 0, money: true },
  ];

  return (
    <motion.div initial="hidden" animate="show" variants={stagger} className="space-y-6">
      {/* HERO HEADER — glass + mesh gradient */}
      <motion.div
        variants={fadeUp}
        className="relative overflow-hidden rounded-2xl border border-white/40 bg-white/70 p-5 shadow-[0_8px_30px_-12px_rgba(15,27,61,0.18)] backdrop-blur-xl sm:p-6"
      >
        {/* aurora glow */}
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#3b6fa0]/20 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 -bottom-20 h-72 w-72 rounded-full bg-[#c9a84c]/20 blur-3xl" />
        <div className="pointer-events-none absolute right-1/3 top-0 h-40 w-40 rounded-full bg-[#7c5cd1]/15 blur-3xl" />

        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#0f1b3d]/10 bg-white/60 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-primary backdrop-blur">
              <Sparkles className="h-3 w-3 text-[#c9a84c]" />
              Owner View · Auto-Generated
            </div>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-[28px]">
              Factory Dashboard
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Live snapshot across all production modules — refreshed {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <motion.span
              initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/60 bg-emerald-50/80 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 backdrop-blur"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live sync
            </motion.span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white/70 px-3 py-1.5 text-[11px] font-semibold text-foreground backdrop-blur">
              <Users className="h-3 w-3" /> {m.kpis.weavers} weavers · {m.kpis.designs} designs
            </span>
          </div>
        </div>
      </motion.div>

      {/* KPI STRIP */}
      <motion.div variants={stagger} className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <motion.div
              key={c.label}
              variants={fadeUp}
              whileHover={{ y: -3, transition: { duration: 0.2 } }}
              className="group relative overflow-hidden rounded-xl border border-border bg-card p-3 shadow-sm transition-shadow hover:shadow-lg"
            >
              {/* subtle radial sheen on hover */}
              <div
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                style={{ background: `radial-gradient(120% 80% at 0% 0%, ${c.accent}14, transparent 60%)` }}
              />
              <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `linear-gradient(90deg, ${c.accent}, color-mix(in oklab, ${c.accent} 40%, #0f1b3d))` }} />
              <div className="relative flex items-center justify-between">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-sm transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3"
                  style={{ background: `linear-gradient(135deg, ${c.accent}, color-mix(in oklab, ${c.accent} 55%, #0f1b3d))` }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="relative mt-2 text-[9px] font-bold uppercase tracking-[0.14em] text-primary">{c.label}</div>
              <div className={`relative mt-0.5 font-display text-2xl font-bold tabular-nums ${c.danger ? "text-destructive" : "text-foreground"}`}>
                {c.money ? (
                  <CountUp value={Math.max(0, Number(c.value) || 0)} format={(n) => inr(n)} />
                ) : (
                  <CountUp value={Number(c.value) || 0} />
                )}
              </div>
              <div className="relative text-[10px] text-muted-foreground">{c.unit}</div>
            </motion.div>
          );
        })}
      </motion.div>

      {/* Pipeline + Source */}
      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="erp-panel relative overflow-hidden p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Production Pipeline</div>
              <div className="font-display text-base font-bold text-foreground">Stage Completion</div>
            </div>
            <TrendingUp className="h-4 w-4 text-primary" />
          </div>
          <div className="space-y-3">
            {m.pipeline.map((p, i) => {
              const pct = Math.round((p.done / p.total) * 100);
              return (
                <motion.div
                  key={p.label}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.06, duration: 0.4, ease: EASE }}
                  className="grid grid-cols-12 items-center gap-2"
                >
                  <div className="col-span-3 text-[12px] font-semibold text-foreground">{p.label}</div>
                  <div className="col-span-7">
                    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[#eef2f7]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, pct)}%` }}
                        transition={{ delay: 0.15 + i * 0.06, duration: 0.9, ease: EASE }}
                        className="h-full rounded-full bg-gradient-to-r from-[#3b6fa0] via-[#1e3a5f] to-[#0f1b3d] shadow-[0_0_8px_rgba(59,111,160,0.4)]"
                      />
                      {/* shimmer */}
                      <motion.div
                        className="absolute inset-y-0 -inset-x-2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/40 to-transparent"
                        initial={{ x: "-100%" }}
                        animate={{ x: "350%" }}
                        transition={{ delay: 0.7 + i * 0.06, duration: 1.2, ease: "easeInOut" }}
                      />
                    </div>
                  </div>
                  <div className="col-span-2 text-right text-[11px] font-bold tabular-nums text-foreground">
                    {p.done}/{p.total} · {pct}%
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        <div className="erp-panel p-4">
          <div className="mb-3">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Source Split</div>
            <div className="font-display text-base font-bold text-foreground">In-House vs Out-Sourced</div>
          </div>
          {m.source.total === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No yarn out yet.</div>
          ) : (
            <ResponsiveContainer width="100%" height={150}>
              <PieChart>
                <defs>
                  <linearGradient id="srcInh" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#5a92c4" />
                    <stop offset="100%" stopColor={STEEL} />
                  </linearGradient>
                  <linearGradient id="srcOth" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#e6c878" />
                    <stop offset="100%" stopColor={GOLD} />
                  </linearGradient>
                </defs>
                <Pie
                  data={[
                    { name: "In-House", value: m.source.inh },
                    { name: "Out-Sourced", value: m.source.oth },
                  ]}
                  dataKey="value" innerRadius={42} outerRadius={62} paddingAngle={4}
                  cornerRadius={4}
                  animationDuration={900}
                  animationBegin={150}
                >
                  <Cell fill="url(#srcInh)" stroke="#fff" strokeWidth={2} />
                  <Cell fill="url(#srcOth)" stroke="#fff" strokeWidth={2} />
                </Pie>
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10, border: "1px solid #e8edf3", boxShadow: "0 4px 12px rgba(15,27,61,0.08)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </motion.div>

      {/* Quality cards */}
      <motion.div variants={stagger} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <QualityCard label="Dying Match Rate" value={m.quality.matchPct} color={EMERALD} sub="Match vs total flagged" />
        <QualityCard label="Sizing Strong Rate" value={m.quality.strongPct} color={STEEL} sub={`Weak: ${m.quality.sizeWeak}`} />
        <QualityCard label="Prod. Completion" value={m.quality.pfCompletion} color={AMBER} sub="Orders finished" />
        <QualityCard label="Overall Yield" value={m.quality.overallYield} color={VIOLET} sub="Raw → Weaving Ready" />
      </motion.div>

      {/* Trend + by Design */}
      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="erp-panel p-4">
          <div className="mb-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Daily Activity</div>
            <div className="font-display text-base font-bold text-foreground">Throughput Trend</div>
          </div>
          {m.trend.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No activity yet.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={m.trend} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="aYarn" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={STEEL} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={STEEL} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aInv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={EMERALD} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={EMERALD} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10, border: "1px solid #e8edf3", boxShadow: "0 4px 12px rgba(15,27,61,0.08)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="yarn" stroke={STEEL} strokeWidth={2.5} fill="url(#aYarn)" animationDuration={900} />
                <Area type="monotone" dataKey="inv" stroke={EMERALD} strokeWidth={2.5} fill="url(#aInv)" animationDuration={900} />
                <Line type="monotone" dataKey="dyed" stroke={VIOLET} strokeWidth={2.5} dot={{ r: 3 }} animationDuration={900} />
                <Line type="monotone" dataKey="sized" stroke={AMBER} strokeWidth={2.5} dot={{ r: 3 }} animationDuration={900} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="erp-panel p-4">
          <div className="mb-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Inventory by Design</div>
            <div className="font-display text-base font-bold text-foreground">Top Designs (Net Pcs)</div>
          </div>
          {m.byDesign.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No inventory yet.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={m.byDesign} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="barDesign" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#5a92c4" />
                    <stop offset="100%" stopColor={NAVY} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10, border: "1px solid #e8edf3", boxShadow: "0 4px 12px rgba(15,27,61,0.08)" }} cursor={{ fill: "rgba(59,111,160,0.06)" }} />
                <Bar dataKey="qty" radius={[8,8,0,0]} fill="url(#barDesign)" animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </motion.div>

      {/* Weaver pay + Colour summary */}
      <motion.div variants={fadeUp} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="erp-panel p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Weaver Pay</div>
              <div className="font-display text-base font-bold text-foreground">Paid vs Balance</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-muted-foreground">Outstanding</div>
              <div className={`font-display text-lg font-bold tabular-nums ${m.totals.wpBal > 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"}`}>{inr(Math.max(0, m.totals.wpBal))}</div>
            </div>
          </div>
          {m.weaverPay.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No weaver pay entries.</div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={m.weaverPay} margin={{ top: 5, right: 10, left: -10, bottom: 0 }} barGap={2}>
                <defs>
                  <linearGradient id="paidG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1f9078" />
                    <stop offset="100%" stopColor={EMERALD} />
                  </linearGradient>
                  <linearGradient id="balG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c84545" />
                    <stop offset="100%" stopColor={RED} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
                <Tooltip contentStyle={{ fontSize: 11, borderRadius: 10, border: "1px solid #e8edf3", boxShadow: "0 4px 12px rgba(15,27,61,0.08)" }} formatter={(v: number) => inr(v)} cursor={{ fill: "rgba(59,111,160,0.06)" }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="paid" stackId="a" fill="url(#paidG)" radius={[0,0,0,0]} animationDuration={900} />
                <Bar dataKey="balance" stackId="a" fill="url(#balG)" radius={[8,8,0,0]} animationDuration={900} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="erp-panel p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Colour Summary</div>
              <div className="font-display text-base font-bold text-foreground">Stock by Colour</div>
            </div>
            <Palette className="h-4 w-4 text-primary" />
          </div>
          {m.colours.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No colour data.</div>
          ) : (
            <div className="space-y-2">
              {m.colours.slice(0, 6).map((c, i) => {
                const max = m.colours[0].qty || 1;
                const pct = Math.max(2, (c.qty / max) * 100);
                const swatch = colourSwatch(c.name);
                return (
                  <motion.div
                    key={c.name}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 * i, duration: 0.4, ease: EASE }}
                    className="group rounded-lg border border-border bg-gradient-to-br from-white to-[#fafbfd] px-3 py-2 transition-all hover:border-[#3b6fa0]/30 hover:shadow-sm"
                  >
                    <div className="flex items-center justify-between text-[12px]">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full ring-2 ring-white shadow-sm transition-transform group-hover:scale-110"
                          style={{ background: swatch, boxShadow: `0 0 0 1px rgba(0,0,0,0.08), 0 0 12px ${swatch}40` }}
                        />
                        <span className="font-semibold text-foreground">{c.name}</span>
                        {c.weak > 0 && <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">{c.weak} weak</span>}
                      </div>
                      <span className="font-bold tabular-nums text-foreground">{c.qty} <span className="text-[10px] font-normal text-muted-foreground">pcs</span></span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#eef2f7]">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ delay: 0.1 + 0.05 * i, duration: 0.8, ease: EASE }}
                        className="h-full rounded-full"
                        style={{ background: `linear-gradient(90deg, ${swatch}, color-mix(in oklab, ${swatch} 60%, #0f1b3d))` }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>

      {/* Alerts */}
      <motion.div variants={fadeUp} className="erp-panel p-4">
        <div className="mb-3 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#c9a84c]" />
          <div className="font-display text-base font-bold text-foreground">Alerts &amp; Actions</div>
          <span className="erp-pill bg-[#e8edf3] text-foreground">{m.alerts.length}</span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {m.alerts.map((a, i) => {
            const bg = a.type === "danger" ? "#FBE7E7" : a.type === "warn" ? "#FFF5DC" : "#E8F1FB";
            const fg = a.type === "danger" ? RED : a.type === "warn" ? "#7a5a14" : "#1e3a5f";
            const Icon = a.type === "danger" ? AlertTriangle : a.type === "warn" ? Clock : CheckCircle2;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i, duration: 0.35 }}
                whileHover={{ y: -2 }}
                className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: bg, color: fg }}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[12px] font-semibold text-foreground">{a.title}</div>
                  <div className="text-[11px] text-muted-foreground">{a.sub}</div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </motion.div>
  );
}

function QualityCard({ label, value, color, sub }: { label: string; value: number; color: string; sub: string }) {
  const data = [{ name: "v", value, fill: color }];
  return (
    <motion.div
      variants={fadeUp}
      whileHover={{ y: -3, transition: { duration: 0.2 } }}
      className="erp-panel group relative overflow-hidden p-4 transition-shadow hover:shadow-lg"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: `radial-gradient(120% 80% at 100% 0%, ${color}14, transparent 60%)` }}
      />
      <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: `linear-gradient(90deg, ${color}, color-mix(in oklab, ${color} 40%, #0f1b3d))` }} />
      <div className="relative flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">{label}</div>
          <div className="mt-1 font-display text-3xl font-bold tabular-nums text-foreground">
            <CountUp value={value} format={(n) => `${Math.round(n)}%`} />
          </div>
          <div className="text-[10px] text-muted-foreground">{sub}</div>
        </div>
        <div className="h-20 w-20">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart innerRadius="70%" outerRadius="100%" data={data} startAngle={90} endAngle={90 - (value / 100) * 360}>
              <RadialBar dataKey="value" cornerRadius={8} background={{ fill: "#eef2f7" }} animationDuration={1100} />
            </RadialBarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </motion.div>
  );
}

function colourSwatch(c: string): string {
  const k = c.toLowerCase();
  const map: Record<string, string> = {
    red: "#dc2626", green: "#16a34a", blue: "#2563eb", yellow: "#facc15",
    black: "#111827", white: "#cbd5e1", pink: "#ec4899", orange: "#f97316",
    purple: "#7c3aed", brown: "#92400e", grey: "#6b7280", gray: "#6b7280",
    maroon: "#7f1d1d", gold: "#c9a84c", silver: "#cbd5e1", navy: "#0f1b3d",
  };
  return map[k] ?? "#94a3b8";
}
