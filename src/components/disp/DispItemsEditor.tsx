import { useState } from "react";
import { Plus, X, Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";

export type DispItem = {
  design: string;
  color: string;
  qty: number | null;
};

function n(x: unknown): number {
  const v = typeof x === "number" ? x : parseFloat(String(x ?? ""));
  return Number.isFinite(v) ? v : 0;
}

export function sumDispItemsQty(items: DispItem[] | null | undefined): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((s, r) => s + n(r?.qty), 0);
}

export function uniqueJoin(items: DispItem[] | null | undefined, key: keyof DispItem): string {
  if (!Array.isArray(items)) return "";
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of items) {
    const v = String(r?.[key] ?? "").trim();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  return out.join(", ");
}

function groupSummary(rows: DispItem[], rateMap?: Map<string, number>) {
  const order: string[] = [];
  const map = new Map<string, { design: string; colors: number; qty: number; rate: number; amount: number }>();
  rows.forEach((r) => {
    if (!r.design) return;
    if (!map.has(r.design)) {
      const rate = rateMap?.get(r.design) ?? 0;
      map.set(r.design, { design: r.design, colors: 0, qty: 0, rate, amount: 0 });
      order.push(r.design);
    }
    const g = map.get(r.design)!;
    if (r.color) g.colors += 1;
    g.qty += n(r.qty);
    g.amount = g.qty * g.rate;
  });
  return order.map((k) => map.get(k)!);
}

export function sumDispItemsAmount(
  items: DispItem[] | null | undefined,
  rateMap?: Map<string, number>,
): number {
  if (!Array.isArray(items) || !rateMap) return 0;
  return items.reduce((s, r) => s + n(r?.qty) * (rateMap.get(String(r?.design ?? "")) ?? 0), 0);
}

const inr = (n: number) =>
  `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function DispItemsEditor({
  value,
  onChange,
  designOptions,
  stockMap, // Map<`${design}__${color}`, number>
  rateMap, // Map<design, rate> — from selected order
  disabled,
}: {
  value: DispItem[] | null | undefined;
  onChange: (next: DispItem[]) => void;
  designOptions: string[];
  stockMap: Map<string, number>;
  rateMap?: Map<string, number>;
  disabled?: boolean;
}) {
  const rows: DispItem[] =
    Array.isArray(value) && value.length > 0
      ? value
      : [{ design: "", color: "", qty: null }];

  // Confirmed view = collapsed summary. Starts confirmed if there is meaningful saved data.
  const [confirmed, setConfirmed] = useState<boolean>(
    () => rows.some((r) => r.design && r.color),
  );

  const setRow = (i: number, patch: Partial<DispItem>) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
    onChange(next);
  };

  const addDesign = () => {
    onChange([...rows, { design: "", color: "", qty: null }]);
  };

  const addColor = (design: string, afterIdx: number) => {
    const next = [...rows];
    next.splice(afterIdx + 1, 0, { design, color: "", qty: null });
    onChange(next);
  };

  const remove = (i: number) => {
    const next = rows.filter((_, idx) => idx !== i);
    onChange(next.length > 0 ? next : [{ design: "", color: "", qty: null }]);
  };

  const coloursForDesign = (design: string): string[] => {
    if (!design) return [];
    const out: string[] = [];
    for (const [key, stock] of stockMap) {
      const [d, c] = key.split("__");
      if (d === design && stock > 0) out.push(c);
    }
    return out.sort((a, b) => a.localeCompare(b));
  };

  const stockFor = (design: string, color: string): number | null => {
    if (!design || !color) return null;
    const v = stockMap.get(`${design}__${color}`);
    return typeof v === "number" ? v : null;
  };

  // ---------- Collapsed (confirmed) summary view ----------
  if (confirmed) {
    const groups = groupSummary(rows, rateMap);
    const totalAmount = groups.reduce((s, g) => s + g.amount, 0);
    const showAmount = !!rateMap && rateMap.size > 0;
    return (
      <div className="space-y-2 rounded-md border border-input bg-background p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Total Pieces:{" "}
            <span className="font-semibold text-foreground">{sumDispItemsQty(rows)}</span>
            {showAmount ? (
              <>
                <span className="mx-2 text-muted-foreground/50">·</span>
                Amount:{" "}
                <span className="font-semibold text-foreground">{inr(totalAmount)}</span>
              </>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => setConfirmed(false)}
            className="h-7 gap-1 text-xs"
          >
            <Pencil className="h-3 w-3" /> Edit
          </Button>
        </div>
        <div className="space-y-1">
          {groups.length === 0 ? (
            <div className="text-[11px] italic text-muted-foreground">
              No items added.
            </div>
          ) : (
            groups.map((g) => (
              <div
                key={g.design}
                className="flex items-center justify-between rounded-md border border-input bg-muted/20 px-3 py-2 text-xs"
              >
                <div className="font-medium">{g.design}</div>
                <div className="text-muted-foreground">
                  <span className="font-semibold text-foreground">{g.colors}</span>{" "}
                  color{g.colors === 1 ? "" : "s"} · Qty:{" "}
                  <span className="font-semibold text-foreground">{g.qty}</span>
                  {showAmount ? (
                    <>
                      {" "}· Rate:{" "}
                      <span className="font-semibold text-foreground">{inr(g.rate)}</span>
                      {" "}· Amount:{" "}
                      <span className="font-semibold text-foreground">{inr(g.amount)}</span>
                    </>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // ---------- Editable rows view ----------
  // Determine, per row, if it's the first occurrence of its design (so we render
  // the design selector) and if it's the last row of its design (so we render the
  // "Add color" button).
  const designFirstIdx = new Map<string, number>();
  const designLastIdx = new Map<string, number>();
  rows.forEach((r, idx) => {
    if (!r.design) return;
    if (!designFirstIdx.has(r.design)) designFirstIdx.set(r.design, idx);
    designLastIdx.set(r.design, idx);
  });

  const hasAny = rows.some((r) => r.design && r.color);

  return (
    <div className="space-y-2 rounded-md border border-input bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Total Pieces:{" "}
          <span className="font-semibold text-foreground">{sumDispItemsQty(rows)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={addDesign}
            className="h-7 gap-1 text-xs"
          >
            <Plus className="h-3 w-3" /> Add design
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={disabled || !hasAny}
            onClick={() => setConfirmed(true)}
            className="h-7 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
          >
            <Check className="h-3 w-3" /> Confirm
          </Button>
        </div>
      </div>

      <div className="space-y-1">
        {rows.map((r, i) => {
          const isFirstOfDesign = r.design ? designFirstIdx.get(r.design) === i : true;
          const isLastOfDesign = r.design ? designLastIdx.get(r.design) === i : true;
          const colours = coloursForDesign(r.design);
          const stock = stockFor(r.design, r.color);
          const exceeds = stock !== null && n(r.qty) > stock;

          return (
            <div
              key={i}
              className="grid grid-cols-[1fr_1fr_110px_70px_28px] items-center gap-2"
            >
              {isFirstOfDesign ? (
                <SearchableSelect
                  value={r.design}
                  onChange={(v) => setRow(i, { design: v, color: "", qty: null })}
                  options={designOptions}
                  disabled={disabled}
                  placeholder="Design"
                />
              ) : (
                <div className="h-9" />
              )}
              <SearchableSelect
                value={r.color}
                onChange={(v) => setRow(i, { color: v })}
                options={colours}
                disabled={disabled || !r.design}
                placeholder={r.design ? "Color" : "Pick design"}
              />
              <Input
                type="number"
                step="any"
                min={0}
                disabled={disabled || !r.color}
                placeholder="Qty"
                value={r.qty === null || r.qty === undefined ? "" : String(r.qty)}
                onChange={(e) =>
                  setRow(i, {
                    qty: e.target.value === "" ? null : parseFloat(e.target.value),
                  })
                }
                className={`h-9 text-right text-xs ${exceeds ? "border-destructive" : ""}`}
              />
              <div
                className={`text-right text-[10px] ${
                  exceeds ? "text-destructive" : "text-muted-foreground"
                }`}
              >
                {stock !== null ? (exceeds ? `Max ${stock}` : `/${stock}`) : ""}
              </div>
              <div className="flex items-center justify-end">
                {isLastOfDesign && r.design ? (
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={disabled}
                    onClick={() => addColor(r.design, i)}
                    className="h-7 w-7 text-muted-foreground hover:text-foreground"
                    title="Add color"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={disabled || rows.length <= 1}
                  onClick={() => remove(i)}
                  className="h-7 w-7 text-muted-foreground hover:text-rose-600"
                  title="Remove"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
