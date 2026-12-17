// Minimal safe formula evaluator for per-row and aggregate KPI formulas.
// Supports: numeric literals, column keys (identifiers), + - * /, parentheses,
// and special functions: SUM(col), AVG(col), COUNT(), MIN(col), MAX(col),
// RUNNING_BALANCE(inCol, outCol) — computed up to and including the current row.

export type Row = Record<string, unknown>;

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || v === "";
}

// --- Per-row formula (e.g. "pcs * rate") -----------------------------------
export function evalRowFormula(formula: string, row: Row, rowIndex: number, allRows: Row[]): number | string {
  if (!formula) return "";
  const f = formula.trim();

  // RUNNING_BALANCE(in, out) — sum of in - out from row 0..rowIndex
  const rb = f.match(/^RUNNING_BALANCE\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (rb) {
    let bal = 0;
    for (let i = 0; i <= rowIndex; i++) {
      bal += num(allRows[i]?.[rb[1]]) - num(allRows[i]?.[rb[2]]);
    }
    return bal;
  }

  // HOURS_BETWEEN(a, b) — fractional hours from a to b, "" if either missing
  const hb = f.match(/^HOURS_BETWEEN\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (hb) {
    const a = row[hb[1]];
    const b = row[hb[2]];
    if (isBlank(a) || isBlank(b)) return "";
    const ta = new Date(String(a)).getTime();
    const tb = new Date(String(b)).getTime();
    if (!Number.isFinite(ta) || !Number.isFinite(tb)) return "";
    return round((tb - ta) / 3600000, 2);
  }

  // PCT_EQ(col, "literal") — 100 if equal, 0 if other non-empty, "" if blank
  const pe = f.match(/^PCT_EQ\(\s*([a-z0-9_]+)\s*,\s*"([^"]*)"\s*\)$/i);
  if (pe) {
    const v = row[pe[1]];
    if (isBlank(v)) return "";
    return String(v) === pe[2] ? 100 : 0;
  }

  // STATUS_FROM_DATES(startAt, endAt) — workflow status string
  const sd = f.match(/^STATUS_FROM_DATES\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (sd) {
    const s = row[sd[1]];
    const e = row[sd[2]];
    if (isBlank(s)) return "Not started";
    if (isBlank(e)) return "In progress";
    const ts = new Date(String(s)).getTime();
    const te = new Date(String(e)).getTime();
    if (!Number.isFinite(ts) || !Number.isFinite(te)) return "Done";
    const days = Math.max(0, Math.round((te - ts) / 86400000));
    return `Done · ${days} day${days === 1 ? "" : "s"}`;
  }

  // ITEMS_SUM(col) — sum of (qty * rate) over a JSON array column of items
  const is = f.match(/^ITEMS_SUM\(\s*([a-z0-9_]+)\s*\)$/i);
  if (is) {
    const arr = row[is[1]];
    if (!Array.isArray(arr)) return "";
    let s = 0;
    for (const it of arr as Array<Record<string, unknown>>) {
      s += num(it?.qty) * num(it?.rate);
    }
    return s;
  }

  return evalExpr(f, (key) => num(row[key]));
}

// --- Aggregate KPI formula (e.g. "SUM(in_qty)") ----------------------------
export function evalKpiFormula(formula: string, rows: Row[]): number | string {
  if (!formula) return "";
  const f = formula.trim();
  // COUNT_FILLED(col) — count rows where col is non-blank
  const cf = f.match(/^COUNT_FILLED\(\s*([a-z0-9_]+)\s*\)$/i);
  if (cf) return rows.filter((r) => !isBlank(r[cf[1]])).length;

  // COUNT_DISTINCT(col) — count unique non-blank values
  const cd = f.match(/^COUNT_DISTINCT\(\s*([a-z0-9_]+)\s*\)$/i);
  if (cd) {
    const s = new Set<string>();
    for (const r of rows) {
      const v = r[cd[1]];
      if (!isBlank(v)) s.add(String(v));
    }
    return s.size;
  }

  // COUNT_BLANK(col) — count rows where col is blank
  const cb = f.match(/^COUNT_BLANK\(\s*([a-z0-9_]+)\s*\)$/i);
  if (cb) return rows.filter((r) => isBlank(r[cb[1]])).length;

  // COUNT_BOTH(a, b) — both filled
  const cbo = f.match(/^COUNT_BOTH\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (cbo) return rows.filter((r) => !isBlank(r[cbo[1]]) && !isBlank(r[cbo[2]])).length;

  // COUNT_ONLY_FIRST(a, b) — a filled, b blank
  const cof = f.match(/^COUNT_ONLY_FIRST\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (cof) return rows.filter((r) => !isBlank(r[cof[1]]) && isBlank(r[cof[2]])).length;

  // AVG_DAYS_BETWEEN(a, b) — avg whole days between a and b for rows where both are filled
  const adb = f.match(/^AVG_DAYS_BETWEEN\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (adb) {
    const diffs: number[] = [];
    for (const r of rows) {
      const a = r[adb[1]]; const b = r[adb[2]];
      if (isBlank(a) || isBlank(b)) continue;
      const ta = new Date(String(a)).getTime();
      const tb = new Date(String(b)).getTime();
      if (!Number.isFinite(ta) || !Number.isFinite(tb)) continue;
      diffs.push(Math.max(0, (tb - ta) / 86400000));
    }
    if (diffs.length === 0) return 0;
    return round(diffs.reduce((a, b) => a + b, 0) / diffs.length, 1);
  }


  if (/^COUNT\(\s*\)$/i.test(f)) return rows.length;

  const m = f.match(/^(SUM|AVG|MIN|MAX)\(\s*([a-z0-9_]+)\s*\)$/i);
  if (m) {
    const [, fn, col] = m;
    // Skip blank cells so empty/N-A rows don't drag aggregates toward 0
    const present = rows.filter((r) => !isBlank(r[col]));
    const vals = present.map((r) => num(r[col]));
    if (vals.length === 0) return 0;
    if (fn.toUpperCase() === "SUM") return vals.reduce((a, b) => a + b, 0);
    if (fn.toUpperCase() === "AVG") return round(vals.reduce((a, b) => a + b, 0) / vals.length, 2);
    if (fn.toUpperCase() === "MIN") return Math.min(...vals);
    if (fn.toUpperCase() === "MAX") return Math.max(...vals);
  }

  const rb = f.match(/^RUNNING_BALANCE\(\s*([a-z0-9_]+)\s*,\s*([a-z0-9_]+)\s*\)$/i);
  if (rb) {
    let bal = 0;
    for (const r of rows) bal += num(r[rb[1]]) - num(r[rb[2]]);
    return bal;
  }

  // Aggregate-as-expression fallback: evaluate using the SUM of each column.
  return evalExpr(f, (key) => rows.reduce((s, r) => s + num(r[key]), 0));
}

function round(n: number, d: number) {
  const p = Math.pow(10, d);
  return Math.round(n * p) / p;
}

// Tiny recursive-descent evaluator for + - * / and parens.
function evalExpr(src: string, resolve: (key: string) => number): number {
  let i = 0;
  function peek() { return src[i]; }
  function skip() { while (i < src.length && /\s/.test(src[i])) i++; }
  function parseExpr(): number { let v = parseTerm(); skip(); while (peek() === "+" || peek() === "-") { const op = src[i++]; const r = parseTerm(); v = op === "+" ? v + r : v - r; skip(); } return v; }
  function parseTerm(): number { let v = parseFactor(); skip(); while (peek() === "*" || peek() === "/") { const op = src[i++]; const r = parseFactor(); v = op === "*" ? v * r : v / r; skip(); } return v; }
  function parseFactor(): number {
    skip();
    if (peek() === "(") { i++; const v = parseExpr(); skip(); if (peek() === ")") i++; return v; }
    if (peek() === "-") { i++; return -parseFactor(); }
    let s = "";
    while (i < src.length && /[a-z0-9_.]/i.test(src[i])) s += src[i++];
    if (!s) return 0;
    if (/^[0-9]/.test(s)) return parseFloat(s);
    return resolve(s);
  }
  try {
    const v = parseExpr();
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export function formatValue(v: number | string, unit?: string | null): string {
  if (v === "" || v === null || v === undefined) return "—";
  const s = typeof v === "number" ? (Number.isInteger(v) ? v.toString() : v.toFixed(2)) : String(v);
  return unit ? `${s} ${unit}` : s;
}
