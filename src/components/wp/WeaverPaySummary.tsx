import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, FileDown } from "lucide-react";
import type { Row } from "@/lib/formula";
import {
  buildJobsFromRows,
  computeJobDue,
  jobSummaryText,
  inr,
  type Job,
  type WpEvent,
} from "@/lib/weaver-pay-jobs";
import { downloadJobPdf } from "@/lib/weaver-pay-pdf";
import { ExportShareDialog } from "@/components/wp/ExportShareDialog";

export function WeaverPaySummary({ rows, pfRows = [] }: { rows: WpEvent[]; pfRows?: Row[] }) {
  const [openWeavers, setOpenWeavers] = useState<Record<string, boolean>>({});
  const [openJobs, setOpenJobs] = useState<Record<string, boolean>>({});
  const [shareState, setShareState] = useState<{ open: boolean; filename: string | null; text: string }>(
    { open: false, filename: null, text: "" },
  );

  const handleExport = (job: Job) => {
    const filename = downloadJobPdf(job);
    setShareState({ open: true, filename, text: jobSummaryText(job) });
  };

  const jobs = useMemo<Job[]>(() => buildJobsFromRows(rows, pfRows), [rows, pfRows]);

  const byWeaver = useMemo(() => {
    const map = new Map<string, Job[]>();
    for (const j of jobs) {
      const w = j.weaver || "(unassigned)";
      (map.get(w) ?? map.set(w, []).get(w)!).push(j);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (b.job_date || "").localeCompare(a.job_date || ""));
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [jobs]);

  // Totals across all jobs
  const totals = useMemo(() => {
    let activeJobs = 0;
    let sareesPending = 0;
    let amountOutstanding = 0;
    for (const j of jobs) {
      const { balance } = computeJobDue(j);
      const settled = j.agreed_sarees > 0 && j.delivered >= j.agreed_sarees && Math.abs(balance) < 0.5;
      if (!settled) activeJobs += 1;
      sareesPending += Math.max(0, j.agreed_sarees - j.delivered);
      amountOutstanding += Math.max(0, balance);
    }
    return { activeJobs, sareesPending, amountOutstanding };
  }, [jobs]);

  if (jobs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
        No production-flow jobs yet. Add a job in Production Flow to start tracking weaver pay.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">Ledger</div>
          <h3 className="font-display text-lg font-bold tracking-tight text-foreground">Weaver-Wise Job Ledger</h3>
        </div>
        <div className="flex gap-3">
          <Stat label="Active Jobs" value={String(totals.activeJobs)} />
          <Stat label="Sarees Pending" value={String(totals.sareesPending)} />
          <Stat label="Outstanding" value={inr(totals.amountOutstanding)} accent="#A32D2D" />
        </div>
      </div>

      <div className="space-y-3">
        {byWeaver.map(([weaver, weaverJobs]) => {
          const wTotal = weaverJobs.reduce(
            (a, j) => {
              const { due, balance } = computeJobDue(j);
              return {
                due: a.due + due,
                paid: a.paid + j.paid,
                bal: a.bal + balance,
                agreed: a.agreed + j.agreed_sarees,
                delivered: a.delivered + j.delivered,
              };
            },
            { due: 0, paid: 0, bal: 0, agreed: 0, delivered: 0 },
          );
          const wOpen = openWeavers[weaver] ?? true;
          return (
            <div key={weaver} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <button
                type="button"
                onClick={() => setOpenWeavers((s) => ({ ...s, [weaver]: !wOpen }))}
                className="flex w-full items-center justify-between gap-3 bg-gradient-to-r from-[#0f1b3d] to-[#1e3a5f] px-4 py-3 text-left text-white"
              >
                <div className="flex items-center gap-3">
                  {wOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  <div>
                    <div className="font-display text-base font-bold">{weaver}</div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9bb8d4]">
                      {weaverJobs.length} job{weaverJobs.length === 1 ? "" : "s"} · {wTotal.delivered}/{wTotal.agreed} sarees
                    </div>
                  </div>
                </div>
                <div className="flex gap-4 text-right">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9bb8d4]">Paid</div>
                    <div className="font-display text-sm font-bold tabular-nums">{inr(wTotal.paid)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9bb8d4]">Balance</div>
                    <div
                      className="font-display text-sm font-bold tabular-nums"
                      style={{ color: Math.abs(wTotal.bal) < 0.5 ? "#9FE1CB" : "#FFB199" }}
                    >
                      {inr(wTotal.bal)}
                    </div>
                  </div>
                </div>
              </button>

              {wOpen && (
                <div className="grid grid-cols-1 gap-3 p-3 lg:grid-cols-2">
                  {weaverJobs.map((j) => {
                    const { extraSarees, extraAmount, deductions, due, balance } = computeJobDue(j);
                    const remainingSarees = Math.max(0, j.agreed_sarees - j.delivered);
                    const progressPct = j.agreed_sarees > 0
                      ? Math.min(100, Math.round((j.delivered / j.agreed_sarees) * 100))
                      : 0;
                    const status =
                      j.agreed_sarees === 0
                        ? "No agreement"
                        : j.delivered >= j.agreed_sarees && Math.abs(balance) < 0.5
                          ? "Settled"
                          : j.delivered >= j.agreed_sarees
                            ? "Complete · Owed"
                            : "In Progress";
                    const settled = status === "Settled";
                    const eventsOpen = openJobs[j.key] ?? false;
                    return (
                      <div key={j.key} className="rounded-lg border border-border bg-muted/40 p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-sm font-bold text-foreground truncate">
                              {j.design || "(no design)"}
                            </div>
                            <div className="mt-0.5 text-[10px] text-muted-foreground">
                              Bill <span className="font-mono">{j.bill_no || "—"}</span>
                              {" · "}Page <span className="font-mono">{j.pt_no || "—"}</span>
                              {j.job_date && <> · {j.job_date}</>}
                            </div>
                          </div>
                          <span
                            className="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                            style={{
                              background: settled ? "#E6F4EF" : status === "In Progress" ? "#FFF3E0" : "#FBE7E7",
                              color: settled ? "#0F6E56" : status === "In Progress" ? "#8a5a00" : "#A32D2D",
                            }}
                          >
                            {status}
                          </span>
                        </div>

                        <div className="mt-2.5">
                          <div className="flex items-baseline justify-between text-[11px]">
                            <span className="text-muted-foreground">Sarees</span>
                            <span className="tabular-nums font-semibold text-foreground">
                              {j.delivered} / {j.agreed_sarees}
                              {remainingSarees > 0 && <span className="text-muted-foreground"> · {remainingSarees} left</span>}
                              {extraSarees > 0 && <span className="text-[#A32D2D]"> · +{extraSarees} extra</span>}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#e8edf3]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${progressPct}%`,
                                background: settled
                                  ? "linear-gradient(90deg,#0F6E56,#10B981)"
                                  : "linear-gradient(90deg,#3b6fa0,#5cbdb9)",
                              }}
                            />
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                          <KV label="Paavu" value={inr(j.total_amount)} />
                          <KV label="Paid" value={inr(j.paid)} positive />
                          {extraAmount > 0 && (
                            <KV
                              label={`Extra (${extraSarees} × ${inr(j.extra_rate)})`}
                              value={`+${inr(extraAmount)}`}
                              accent="#A32D2D"
                            />
                          )}
                          {deductions > 0 && (
                            <KV
                              label="Deductions"
                              value={`-${inr(deductions)}`}
                              accent="#A32D2D"
                            />
                          )}
                          <KV label="Total Due" value={inr(due)} />
                        </div>

                        <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Balance
                          </span>
                          <span
                            className="font-display text-base font-bold tabular-nums"
                            style={{ color: Math.abs(balance) < 0.5 ? "#0F6E56" : balance > 0 ? "#A32D2D" : "#8a5a00" }}
                          >
                            {inr(balance)}
                          </span>
                        </div>

                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleExport(j)}
                            className="flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-card py-1 text-[10px] font-semibold uppercase tracking-wider text-foreground hover:bg-muted"
                            title="Export PDF & share"
                          >
                            <FileDown className="h-3 w-3" />
                            Export PDF
                          </button>
                          {j.events.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setOpenJobs((s) => ({ ...s, [j.key]: !eventsOpen }))}
                              className="flex flex-1 items-center justify-center gap-1 rounded-md border border-border bg-card py-1 text-[10px] font-semibold uppercase tracking-wider text-primary hover:bg-muted"
                            >
                              {eventsOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              {eventsOpen ? "Hide" : "Show"} {j.events.length} event{j.events.length === 1 ? "" : "s"}
                            </button>
                          )}
                        </div>


                        {eventsOpen && j.events.length > 0 && (
                          <div className="mt-2 space-y-1">
                            {[...j.events]
                              .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
                              .map((e, i) => (
                                <div
                                  key={i}
                                  className="flex items-center justify-between gap-2 rounded-md bg-card px-2 py-1.5 text-[11px]"
                                >
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                                      style={{
                                        background:
                                          e.type === "Inward"
                                            ? "#E0F0FF"
                                            : e.type === "Payment"
                                              ? "#F0E6FF"
                                              : "#E6F7EC",
                                        color:
                                          e.type === "Inward"
                                            ? "#1e3a5f"
                                            : e.type === "Payment"
                                              ? "#5b21b6"
                                              : "#14532d",
                                      }}
                                    >
                                      {e.type || "—"}
                                    </span>
                                    <span className="text-muted-foreground">{e.date || "—"}</span>
                                    {e.inward_no && (e.type === "Inward" || e.type === "Inward + Payment") && (
                                      <span className="text-muted-foreground">· Inward #{e.inward_no}</span>
                                    )}
                                    {e.method && <span className="text-muted-foreground">· {e.method}</span>}
                                  </div>
                                  <span className="tabular-nums font-semibold text-foreground">
                                    {e.type === "Inward + Payment"
                                      ? `${e.sarees} pcs · ${inr(e.amount)}`
                                      : e.type === "Inward"
                                        ? `${e.sarees} pcs`
                                        : e.amount
                                          ? inr(e.amount)
                                          : "—"}
                                  </span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <ExportShareDialog
        open={shareState.open}
        onOpenChange={(o) => setShareState((s) => ({ ...s, open: o }))}
        filename={shareState.filename}
        summaryText={shareState.text}
      />
    </div>
  );
}

function KV({ label, value, positive, accent }: { label: string; value: string; positive?: boolean; accent?: string }) {
  const colorStyle = accent ? { color: accent } : positive ? { color: "#0F6E56" } : undefined;
  return (
    <>
      <span className="text-muted-foreground">{label}</span>
      <span
        className={`text-right tabular-nums font-semibold ${colorStyle ? "" : "text-foreground"}`}
        style={colorStyle}
      >
        {value}
      </span>
    </>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-right shadow-sm">
      <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</div>
      <div
        className={`font-display text-base font-bold tabular-nums ${accent ? "" : "text-foreground"}`}
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

