import type { Row } from "@/lib/formula";
import { sumDeductions, type Deduction } from "@/components/wp/WpDeductionsEditor";

export type WpEvent = Row & { _id?: string };

export type JobEvent = {
  date: string;
  type: string;
  sarees: number;
  amount: number;
  method: string;
  txn: string;
  remarks: string;
  deductions: number;
  inward_no?: string;
};

export type Job = {
  key: string;
  bill_no: string;
  pt_no: string;
  weaver: string;
  design: string;
  job_date: string;
  agreed_sarees: number;
  /** Paavu Value (PF rate_per_saree, treated as full agreed amount for the paavu). */
  paavu_value: number;
  /** Extra wages from PF (extra_meters × extra_rate) added at agreement time. */
  extra_wages_pf: number;
  /** PF total_amount = paavu_value + extra_wages_pf. */
  total_amount: number;
  /** Per-extra-saree rate from PF (ABOVE N SAREE column). */
  extra_rate: number;
  /** Pro-rated rate (total/agreed) — kept for back-compat callers. */
  rate: number;
  delivered: number;
  paid: number;
  /** Total deductions summed across all WP rows for this job. */
  deductions: number;
  events: JobEvent[];
};

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

export function jobKey(billNo: unknown, ptNo: unknown): string {
  return `${String(billNo ?? "").trim()}|${String(ptNo ?? "").trim()}`;
}

export function buildJobsFromRows(rows: WpEvent[], pfRows: Row[] = []): Job[] {
  const map = new Map<string, Job>();
  for (const pf of pfRows) {
    const bill = String(pf.bill_no ?? "").trim();
    const pt = String(pf.pt_no ?? "").trim();
    if (!bill && !pt) continue;
    const key = jobKey(bill, pt);
    const agreed = num(pf.sarees);
    const paavu = num(pf.rate_per_saree);
    const extraWages = num(pf.extra_wages);
    const total = paavu + extraWages;
    map.set(key, {
      key,
      bill_no: bill,
      pt_no: pt,
      weaver: String(pf.weaver ?? "").trim(),
      design: String(pf.design ?? "").trim(),
      job_date: String(pf.date ?? "").slice(0, 10),
      agreed_sarees: agreed,
      paavu_value: paavu,
      extra_wages_pf: extraWages,
      total_amount: total,
      extra_rate: num(pf.extra_rate),
      rate: agreed > 0 ? total / agreed : 0,
      delivered: 0,
      paid: 0,
      deductions: 0,
      events: [],
    });
  }
  for (const r of rows) {
    const key = jobKey(r.bill_no, r.pt_no);
    if (!key || key === "|") continue;
    let job = map.get(key);
    if (!job) {
      job = {
        key,
        bill_no: String(r.bill_no ?? "").trim(),
        pt_no: String(r.pt_no ?? "").trim(),
        weaver: String(r.weaver ?? "").trim(),
        design: String(r.design ?? "").trim(),
        job_date: "",
        agreed_sarees: 0,
        paavu_value: 0,
        extra_wages_pf: 0,
        total_amount: 0,
        extra_rate: 0,
        rate: 0,
        delivered: 0,
        paid: 0,
        deductions: 0,
        events: [],
      };
      map.set(key, job);
    }
    const type = String(r.type ?? "");
    const sarees = num(r.sarees_delivered);
    const amount = num(r.amount_paid);
    const ded = sumDeductions(r.deductions as Deduction[] | null | undefined);
    const isInward = type === "Inward" || type === "Inward + Payment";
    const isPayment = type === "Payment" || type === "Inward + Payment";
    if (isInward) job.delivered += sarees;
    if (isPayment) job.paid += amount;
    job.deductions += ded;
    job.events.push({
      date: String(r.date ?? "").slice(0, 10),
      type,
      sarees,
      amount,
      method: String(r.method ?? ""),
      txn: String(r.txn_id ?? ""),
      remarks: String(r.remarks ?? ""),
      deductions: ded,
      inward_no: String(r.saree_bill_no ?? ""),
    });
  }
  return Array.from(map.values()).filter((j) => j.weaver || j.events.length > 0);
}

export type JobDue = {
  extraSarees: number;
  extraAmount: number;
  deductions: number;
  due: number;
  balance: number;
};

/** Canonical "what does the weaver owe / are we owed" calculation. */
export function computeJobDue(job: Job): JobDue {
  const extraSarees = Math.max(0, job.delivered - job.agreed_sarees);
  const extraAmount = extraSarees * job.extra_rate;
  const deductions = job.deductions;
  const due = Math.max(0, job.total_amount + extraAmount - deductions);
  const balance = due - job.paid;
  return { extraSarees, extraAmount, deductions, due, balance };
}

export function jobStatus(job: Job): "Settled" | "Complete · Owed" | "In Progress" | "No agreement" {
  const { balance } = computeJobDue(job);
  if (job.agreed_sarees === 0) return "No agreement";
  if (job.delivered >= job.agreed_sarees && Math.abs(balance) < 0.5) return "Settled";
  if (job.delivered >= job.agreed_sarees) return "Complete · Owed";
  return "In Progress";
}

export function jobOrderId(job: Job): string {
  const src = job.job_date ? new Date(job.job_date) : new Date();
  const d = isNaN(src.getTime()) ? new Date() : src;
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `SO-${mm}${dd}-${d.getFullYear()}`;
}

export function inr(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
}

export function jobSummaryText(job: Job): string {
  const orderId = jobOrderId(job);
  const status = jobStatus(job);
  const { extraSarees, extraAmount, deductions, due, balance } = computeJobDue(job);
  const lines = [
    `*Saree Order ${orderId}*`,
    `Weaver: ${job.weaver || "—"}`,
    `Design: ${job.design || "—"}`,
    `Reference: Bill ${job.bill_no || "—"} · Page ${job.pt_no || "—"}`,
    `Sarees: ${job.delivered} / ${job.agreed_sarees}${extraSarees > 0 ? ` (+${extraSarees} extra)` : ""}`,
    `Paavu: ${inr(job.total_amount)}`,
    extraAmount > 0 ? `Extra (${extraSarees} × ${inr(job.extra_rate)}): ${inr(extraAmount)}` : null,
    deductions > 0 ? `Deductions: -${inr(deductions)}` : null,
    `Total Due: ${inr(due)} · Paid: ${inr(job.paid)}`,
    `Balance: ${inr(balance)}`,
    `Status: ${status}`,
    ``,
    `PDF has been downloaded — please attach it to this chat.`,
  ].filter(Boolean) as string[];
  return lines.join("\n");
}
