import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { type Job, jobOrderId, jobStatus, inr, computeJobDue } from "@/lib/weaver-pay-jobs";
import type { Row } from "@/lib/formula";

const NAVY: [number, number, number] = [15, 27, 61];
const NAVY_SOFT: [number, number, number] = [30, 58, 95];
const CREAM_BG: [number, number, number] = [253, 248, 240];
const BORDER: [number, number, number] = [232, 237, 243];
const MUTED: [number, number, number] = [110, 120, 140];
const TEXT: [number, number, number] = [25, 35, 55];
const STATUS_BG: Record<string, [number, number, number]> = {
  Settled: [230, 244, 239],
  "Complete · Owed": [251, 231, 231],
  "In Progress": [255, 243, 224],
  "No agreement": [232, 237, 243],
};
const STATUS_FG: Record<string, [number, number, number]> = {
  Settled: [15, 110, 86],
  "Complete · Owed": [163, 45, 45],
  "In Progress": [138, 90, 0],
  "No agreement": [30, 58, 95],
};

function fmtDateLong(s: string): string {
  if (!s) return "—";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d
    .toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    .toUpperCase();
}

function setFill(doc: jsPDF, rgb: [number, number, number]) {
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
}
function setDraw(doc: jsPDF, rgb: [number, number, number]) {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
}
function setText(doc: jsPDF, rgb: [number, number, number]) {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

function sectionHeader(doc: jsPDF, x: number, y: number, label: string): number {
  setFill(doc, NAVY);
  doc.roundedRect(x, y, 55, 8, 1.5, 1.5, "F");
  setText(doc, [255, 255, 255]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(label, x + 4, y + 5.6);
  return y + 8;
}

function panel(doc: jsPDF, x: number, y: number, w: number, h: number) {
  setFill(doc, [255, 255, 255]);
  setDraw(doc, BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2, 2, "FD");
}

export function buildJobPdf(job: Job, _pfRow?: Row): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageW - margin * 2;

  // Cream background band across the whole page
  setFill(doc, CREAM_BG);
  doc.rect(0, 0, pageW, doc.internal.pageSize.getHeight(), "F");

  let y = 18;

  // Title
  setText(doc, NAVY);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("SAREE ORDER DETAILS", pageW / 2, y, { align: "center" });
  y += 4;
  setDraw(doc, NAVY_SOFT);
  doc.setLineWidth(0.5);
  doc.line(pageW / 2 - 35, y, pageW / 2 + 35, y);
  doc.setFontSize(10);
  doc.text("◆", pageW / 2, y + 3.2, { align: "center" });
  y += 10;

  // Meta row
  const status = jobStatus(job);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  setText(doc, TEXT);
  doc.text("ORDER ID", margin, y);
  doc.setFont("helvetica", "normal");
  doc.text(`:  ${jobOrderId(job)}`, margin + 22, y);
  doc.setFont("helvetica", "bold");
  doc.text("DATE", margin, y + 6);
  doc.setFont("helvetica", "normal");
  doc.text(`:  ${fmtDateLong(job.job_date)}`, margin + 22, y + 6);

  // Status pill
  const pillBg = STATUS_BG[status] ?? STATUS_BG["No agreement"];
  const pillFg = STATUS_FG[status] ?? STATUS_FG["No agreement"];
  const pillText = status.toUpperCase();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const pillW = doc.getTextWidth(pillText) + 10;
  const pillX = pageW - margin - pillW;
  setFill(doc, pillBg);
  doc.roundedRect(pillX, y - 3.5, pillW, 7.5, 3.5, 3.5, "F");
  setText(doc, pillFg);
  doc.text(pillText, pillX + pillW / 2, y + 1.6, { align: "center" });
  setText(doc, TEXT);

  y += 14;

  // ORDER SUMMARY
  y = sectionHeader(doc, margin, y, "ORDER SUMMARY");
  const summaryH = 48;
  panel(doc, margin, y, contentW, summaryH);
  const leftX = margin + 5;
  const midX = margin + contentW / 2 + 5;
  let sy = y + 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  setText(doc, TEXT);
  doc.text("DESIGN", leftX, sy);
  doc.setFont("helvetica", "normal");
  doc.text(`:  ${job.design || "—"}`, leftX + 24, sy);
  doc.setFont("helvetica", "bold");
  doc.text("REFERENCE", leftX, sy + 7);
  doc.setFont("helvetica", "normal");
  doc.text(`:  Bill ${job.bill_no || "—"} · Page ${job.pt_no || "—"}`, leftX + 24, sy + 7);

  const { extraSarees: extra, extraAmount: extraDue, deductions, due } = computeJobDue(job);

  doc.setFont("helvetica", "bold");
  doc.text("SAREES ORDERED", midX, sy);
  doc.setFont("helvetica", "normal");
  const sareesText =
    extra > 0
      ? `:  ${job.agreed_sarees} / ${job.delivered - extra} + ${extra} extra`
      : `:  ${job.agreed_sarees} / ${job.delivered}`;
  doc.text(sareesText, midX + 34, sy);

  // Amount block right-aligned
  const amtLabelX = midX;
  const amtValX = margin + contentW - 6;
  let ay = sy + 10;
  const amtRows: Array<[string, string]> = [
    ["PAAVU", inr(job.total_amount)],
    ["PAID AMOUNT", inr(job.paid)],
  ];
  if (extra > 0) amtRows.push([`EXTRA (${extra} × ${inr(job.extra_rate)})`, `+${inr(extraDue)}`]);
  if (deductions > 0) amtRows.push(["DEDUCTIONS", `-${inr(deductions)}`]);

  doc.setFontSize(9);
  for (const [lbl, val] of amtRows) {
    doc.setFont("helvetica", "bold");
    setText(doc, TEXT);
    doc.text(lbl, amtLabelX, ay);
    doc.setFont("helvetica", "normal");
    doc.text(`:`, amtLabelX + 34, ay);
    doc.text(val, amtValX, ay, { align: "right" });
    ay += 6;
  }
  // Dashed separator
  setDraw(doc, BORDER);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(amtLabelX, ay - 1, amtValX, ay - 1);
  doc.setLineDashPattern([], 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  setText(doc, NAVY);
  doc.text("TOTAL DUE", amtLabelX, ay + 4);
  doc.text(`:`, amtLabelX + 34, ay + 4);
  doc.text(inr(due), amtValX, ay + 4, { align: "right" });
  setText(doc, TEXT);

  y += summaryH + 6;

  // EVENTS
  y = sectionHeader(doc, margin, y, "EVENTS");
  const eventRows = job.events
    .slice()
    .sort((a, b) => (a.date || "").localeCompare(b.date || ""))
    .map((e) => {
      const qty =
        e.type === "Inward + Payment"
          ? `${e.sarees} pcs · ${inr(e.amount)}`
          : e.type === "Inward"
            ? `${e.sarees} pcs`
            : e.amount
              ? inr(e.amount)
              : "—";
      const desc =
        e.type === "Payment"
          ? [e.method, e.txn, e.remarks].filter(Boolean).join(" · ")
          : [e.remarks].filter(Boolean).join(" · ");
      const typeLabel =
        e.type === "Inward" ? "DELIVERY" : e.type === "Payment" ? "PAYMENT" : "DELIVERY + PAY";
      return [typeLabel, e.date || "—", desc || "", qty];
    });

  if (eventRows.length === 0) {
    panel(doc, margin, y, contentW, 14);
    setText(doc, MUTED);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.text("No events recorded yet.", margin + 5, y + 9);
    setText(doc, TEXT);
    y += 16;
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["EVENT", "DATE", "DESCRIPTION", "QUANTITY"]],
      body: eventRows,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 9,
        textColor: TEXT,
        lineColor: BORDER,
        lineWidth: 0.2,
        fillColor: [255, 255, 255],
      },
      headStyles: {
        fillColor: [248, 244, 235],
        textColor: NAVY,
        fontStyle: "bold",
        fontSize: 8.5,
        halign: "left",
      },
      columnStyles: {
        0: { cellWidth: 32, textColor: [163, 45, 45], fontStyle: "bold" },
        1: { cellWidth: 28 },
        2: { cellWidth: "auto" as unknown as number },
        3: { cellWidth: 35, halign: "right", fontStyle: "bold" },
      },
    });
    // @ts-expect-error lastAutoTable is added by the plugin
    y = (doc.lastAutoTable?.finalY ?? y) + 6;
  }

  // DESIGN DETAILS
  y = sectionHeader(doc, margin, y, "DESIGN DETAILS");
  const ddH = 32;
  panel(doc, margin, y, contentW, ddH);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  setText(doc, NAVY);
  doc.text((job.design || "—").toUpperCase(), margin + 5, y + 8);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  setText(doc, TEXT);
  const designBullets: Array<[string, string]> = [
    ["Weaver", job.weaver || "—"],
    ["Bill / Page", `${job.bill_no || "—"} · ${job.pt_no || "—"}`],
    ["Paavu Value", inr(job.paavu_value)],
    ["Extra / saree", inr(job.extra_rate)],
  ];
  let dy = y + 15;
  for (const [k, v] of designBullets) {
    doc.text("•", margin + 5, dy);
    doc.setFont("helvetica", "bold");
    doc.text(k, margin + 10, dy);
    doc.setFont("helvetica", "normal");
    doc.text(`:  ${v}`, margin + 40, dy);
    dy += 5.5;
  }
  y += ddH + 6;

  // ORDER STATUS
  y = sectionHeader(doc, margin, y, "ORDER STATUS");
  const osH = 32;
  panel(doc, margin, y, contentW, osH);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  const balance = due - job.paid;
  const rows: Array<[string, string, [number, number, number]?]> = [
    ["STATUS", status.toUpperCase(), pillFg],
    ["ORDERED QTY", String(job.agreed_sarees)],
    ["DELIVERED QTY", `${job.delivered} pcs`],
    ["OUTSTANDING", inr(balance), balance > 0.5 ? [163, 45, 45] : [15, 110, 86]],
  ];
  let oy = y + 8;
  for (const [k, v, color] of rows) {
    doc.setFont("helvetica", "bold");
    setText(doc, TEXT);
    doc.text(k, margin + 5, oy);
    doc.setFont("helvetica", "normal");
    doc.text(":", margin + 38, oy);
    if (color) setText(doc, color);
    doc.setFont("helvetica", "bold");
    doc.text(v, margin + 42, oy);
    setText(doc, TEXT);
    oy += 5.5;
  }
  y += osH + 8;

  // Footer
  setDraw(doc, BORDER);
  doc.setLineWidth(0.4);
  doc.line(margin + 30, y, pageW - margin - 30, y);
  setText(doc, NAVY);
  doc.setFont("times", "italic");
  doc.setFontSize(14);
  doc.text("Thank you!", pageW / 2, y + 6, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  setText(doc, TEXT);
  doc.text("Please confirm once the order is ready.", pageW / 2, y + 12, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.text("WE APPRECIATE YOUR FINE WORK.", pageW / 2, y + 17, { align: "center" });

  return doc;
}

export function downloadJobPdf(job: Job, pfRow?: Row): string {
  const doc = buildJobPdf(job, pfRow);
  const safeWeaver = (job.weaver || "weaver").replace(/[^A-Za-z0-9]+/g, "_");
  const filename = `${jobOrderId(job)}-${safeWeaver}-Bill${job.bill_no || "X"}-Page${job.pt_no || "X"}.pdf`;
  doc.save(filename);
  return filename;
}
