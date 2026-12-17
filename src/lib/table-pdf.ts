import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatValue, type Row } from "@/lib/formula";

type ColLite = {
  key: string;
  label: string;
  data_type: string;
  unit: string | null;
};

export type TablePdfOptions = {
  moduleName: string;
  tableName: string;
  columns: ColLite[];
  rows: Array<{ values: Row }>;
  startDate?: string;
  endDate?: string;
};

function fmtCell(val: unknown, col: ColLite): string {
  if (val == null || val === "") return "";
  if (typeof val === "boolean") return val ? "Yes" : "";
  if (col.data_type === "date") return String(val).slice(0, 10);
  try {
    return String(formatValue(val as number | string, col.unit));
  } catch {
    return String(val);
  }
}

export function downloadTablePdf(opts: TablePdfOptions): string {
  const { moduleName, tableName, columns, rows, startDate, endDate } = opts;
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`${moduleName} — ${tableName}`, 40, 36);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const meta: string[] = [];
  if (startDate || endDate) {
    meta.push(`Date: ${startDate || "…"} → ${endDate || "…"}`);
  }
  meta.push(`Rows: ${rows.length}`);
  meta.push(`Generated: ${new Date().toLocaleString()}`);
  doc.text(meta.join("    |    "), 40, 52);

  const head = [["#", ...columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label))]];
  const body = rows.map((r, i) => [
    String(i + 1),
    ...columns.map((c) => fmtCell((r.values as Row)?.[c.key], c)),
  ]);

  autoTable(doc, {
    head,
    body,
    startY: 64,
    styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: [30, 58, 95], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    margin: { left: 24, right: 24 },
    tableWidth: pageW - 48,
    didDrawPage: (data) => {
      const str = `Page ${doc.getNumberOfPages()}`;
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(str, pageW - 40, doc.internal.pageSize.getHeight() - 16, { align: "right" });
      doc.setTextColor(0);
    },
  });

  const dateTag = startDate || endDate
    ? `_${startDate || "any"}_${endDate || "any"}`
    : `_${new Date().toISOString().slice(0, 10)}`;
  const filename = `${moduleName.replace(/\s+/g, "-")}_${tableName.replace(/\s+/g, "-")}${dateTag}.pdf`;
  doc.save(filename);
  return filename;
}
