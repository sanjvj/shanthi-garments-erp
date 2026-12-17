/**
 * Build script for the AJ-ERP-SOP DOCX + PDF artifacts.
 *
 * Run with:  bun scripts/build-sop.ts
 *
 * Reads:   src/lib/sop-content.ts
 * Writes:  public/AJ-ERP-SOP.docx          (served by the in-app download button)
 *          public/AJ-ERP-SOP.pdf           (best-effort, via libreoffice if available)
 *          /mnt/documents/AJ-ERP-SOP.docx  (artifact delivery)
 *          /mnt/documents/AJ-ERP-SOP.pdf   (artifact delivery)
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { execFileSync } from "node:child_process";

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  LevelFormat,
  PageBreak,
  PageNumber,
  PageOrientation,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

import { SOP, type SopBlock, type SopPart, type SopSection } from "../src/lib/sop-content";

// --- Style helpers --------------------------------------------------
const FONT = "Arial";
const BORDER = { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" } as const;
const CELL_BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
const TABLE_WIDTH = 9360; // US Letter content width @ 1" margins

function text(t: string, opts: { bold?: boolean; size?: number; color?: string } = {}): TextRun {
  return new TextRun({ text: t, font: FONT, bold: opts.bold, size: opts.size, color: opts.color });
}

function para(t: string, opts: { spaceAfter?: number; bold?: boolean } = {}): Paragraph {
  return new Paragraph({
    spacing: { after: opts.spaceAfter ?? 120 },
    children: [text(t, { bold: opts.bold, size: 22 })], // 11pt
  });
}

function h1(t: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 200 },
    children: [text(t, { bold: true, size: 32, color: "0F1B3D" })],
  });
}
function h2(t: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    children: [text(t, { bold: true, size: 26, color: "1E3A5F" })],
  });
}
function h3(t: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 180, after: 80 },
    children: [text(t, { bold: true, size: 23, color: "3B6FA0" })],
  });
}

function callout(tone: "info" | "warn" | "tip", body: string): Paragraph {
  const label = tone === "warn" ? "WARNING" : tone === "tip" ? "TIP" : "NOTE";
  const color = tone === "warn" ? "9A3412" : tone === "tip" ? "065F46" : "1E40AF";
  return new Paragraph({
    spacing: { before: 100, after: 140 },
    border: {
      left: { style: BorderStyle.SINGLE, size: 12, color, space: 8 },
      top: { style: BorderStyle.SINGLE, size: 2, color: "DDDDDD", space: 6 },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: "DDDDDD", space: 6 },
      right: { style: BorderStyle.SINGLE, size: 2, color: "DDDDDD", space: 6 },
    },
    children: [text(label + ": ", { bold: true, size: 20, color }), text(body, { size: 22 })],
  });
}

function bulletPara(t: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "bullets", level: 0 },
    spacing: { after: 60 },
    children: [text(t, { size: 22 })],
  });
}
function numberPara(t: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "numbers", level: 0 },
    spacing: { after: 60 },
    children: [text(t, { size: 22 })],
  });
}

function buildTable(headers: string[], rows: string[][]): Table {
  const n = headers.length;
  const colWidth = Math.floor(TABLE_WIDTH / n);
  const colWidths = Array.from({ length: n }, (_, i) =>
    i === n - 1 ? TABLE_WIDTH - colWidth * (n - 1) : colWidth,
  );

  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map(
      (h, i) =>
        new TableCell({
          borders: CELL_BORDERS,
          width: { size: colWidths[i], type: WidthType.DXA },
          shading: { fill: "1E3A5F", type: ShadingType.CLEAR, color: "auto" },
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: [
            new Paragraph({
              children: [text(h, { bold: true, size: 20, color: "FFFFFF" })],
            }),
          ],
        }),
    ),
  });

  const bodyRows = rows.map(
    (row, r) =>
      new TableRow({
        children: row.map(
          (cell, i) =>
            new TableCell({
              borders: CELL_BORDERS,
              width: { size: colWidths[i], type: WidthType.DXA },
              shading: r % 2 === 0 ? undefined : { fill: "F5F7FB", type: ShadingType.CLEAR, color: "auto" },
              margins: { top: 70, bottom: 70, left: 120, right: 120 },
              children: [
                new Paragraph({
                  spacing: { after: 0 },
                  children: [text(cell, { size: 20 })],
                }),
              ],
            }),
        ),
      }),
  );

  return new Table({
    width: { size: TABLE_WIDTH, type: WidthType.DXA },
    columnWidths: colWidths,
    rows: [headerRow, ...bodyRows],
  });
}

function renderBlock(b: SopBlock): (Paragraph | Table)[] {
  switch (b.kind) {
    case "p":
      return [para(b.text)];
    case "bullets":
      return b.items.map(bulletPara);
    case "steps":
      return b.items.map(numberPara);
    case "callout":
      return [callout(b.tone, b.text)];
    case "table":
      return [
        buildTable(b.headers, b.rows),
        new Paragraph({ spacing: { after: 120 }, children: [] }),
      ];
  }
}

function renderSection(s: SopSection): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [h3(s.title)];
  for (const b of s.blocks) out.push(...renderBlock(b));
  if (s.sub?.length) for (const sub of s.sub) out.push(...renderSection(sub));
  return out;
}

function renderPart(part: SopPart): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    h1(part.title),
  ];
  if (part.intro) out.push(para(part.intro));
  for (const s of part.sections) out.push(...renderSection(s));
  return out;
}

// --- Document assembly ---------------------------------------------
function buildDoc(): Document {
  const cover: (Paragraph | Table)[] = [
    new Paragraph({ spacing: { before: 2400, after: 200 }, alignment: AlignmentType.CENTER, children: [text(SOP.title, { bold: true, size: 48, color: "0F1B3D" })] }),
    new Paragraph({ spacing: { after: 200 }, alignment: AlignmentType.CENTER, children: [text("Standard Operating Procedure", { size: 28, color: "3B6FA0" })] }),
    new Paragraph({ spacing: { before: 600 }, alignment: AlignmentType.CENTER, children: [text(`Version ${SOP.version}`, { size: 22 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [text(`Updated ${SOP.updated}`, { size: 22 })] }),
    new Paragraph({ spacing: { before: 1800 }, alignment: AlignmentType.CENTER, children: [text("Confidential — internal use only", { size: 18, color: "94A3B8" })] }),
  ];

  const toc: (Paragraph | Table)[] = [
    new Paragraph({ children: [new PageBreak()] }),
    h1("Contents"),
  ];
  for (const part of SOP.parts) {
    toc.push(new Paragraph({ spacing: { before: 160, after: 80 }, children: [text(part.title, { bold: true, size: 26, color: "1E3A5F" })] }));
    for (const s of part.sections) {
      toc.push(new Paragraph({ spacing: { after: 40 }, children: [text("    • " + s.title, { size: 22 })] }));
    }
  }

  const body: (Paragraph | Table)[] = [];
  for (const part of SOP.parts) body.push(...renderPart(part));

  return new Document({
    creator: "Shanthi ERP",
    title: SOP.title,
    description: "Standard Operating Procedure for Admin and Staff users",
    styles: {
      default: { document: { run: { font: FONT, size: 22 } } },
    },
    numbering: {
      config: [
        {
          reference: "bullets",
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: "\u2022",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
        {
          reference: "numbers",
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "%1.",
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840, orientation: PageOrientation.PORTRAIT },
            margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [text(SOP.title + "  ·  v" + SOP.version, { size: 16, color: "94A3B8" })],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  text("Page ", { size: 16, color: "94A3B8" }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "94A3B8", font: FONT }),
                  text(" of ", { size: 16, color: "94A3B8" }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: "94A3B8", font: FONT }),
                ],
              }),
            ],
          }),
        },
        children: [...cover, ...toc, ...body],
      },
    ],
  });
}

// --- Run ------------------------------------------------------------
async function main() {
  const doc = buildDoc();
  const buf = await Packer.toBuffer(doc);

  const publicDir = path.resolve("public");
  const docsDir = "/mnt/documents";
  fs.mkdirSync(publicDir, { recursive: true });
  try { fs.mkdirSync(docsDir, { recursive: true }); } catch {}

  const publicDocx = path.join(publicDir, "AJ-ERP-SOP.docx");
  fs.writeFileSync(publicDocx, buf);
  try { fs.copyFileSync(publicDocx, path.join(docsDir, "AJ-ERP-SOP.docx")); } catch {}
  console.log("Wrote", publicDocx, "(", buf.length, "bytes )");

  // PDF via libreoffice if available
  try {
    execFileSync("which", ["libreoffice"], { stdio: "pipe" });
    execFileSync(
      "libreoffice",
      ["--headless", "--convert-to", "pdf", "--outdir", publicDir, publicDocx],
      { stdio: "inherit" },
    );
    const publicPdf = path.join(publicDir, "AJ-ERP-SOP.pdf");
    if (fs.existsSync(publicPdf)) {
      try { fs.copyFileSync(publicPdf, path.join(docsDir, "AJ-ERP-SOP.pdf")); } catch {}
      console.log("Wrote", publicPdf);
    }
  } catch {
    console.warn("libreoffice not available; skipping PDF generation. DOCX is ready.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
