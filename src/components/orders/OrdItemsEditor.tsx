import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";

export type OrdItem = {
  design: string;
  qty: number | null;
  rate: number | null;
};

function n(x: unknown): number {
  const v = typeof x === "number" ? x : parseFloat(String(x ?? ""));
  return Number.isFinite(v) ? v : 0;
}

export function sumOrdItemsAmount(items: OrdItem[] | null | undefined): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((s, r) => s + n(r?.qty) * n(r?.rate), 0);
}

export function sumOrdItemsQty(items: OrdItem[] | null | undefined): number {
  if (!Array.isArray(items)) return 0;
  return items.reduce((s, r) => s + n(r?.qty), 0);
}

export function OrdItemsEditor({
  value,
  onChange,
  designOptions,
  disabled,
}: {
  value: OrdItem[] | null | undefined;
  onChange: (next: OrdItem[]) => void;
  designOptions: string[];
  disabled?: boolean;
}) {
  const rows = Array.isArray(value) && value.length > 0
    ? value
    : [{ design: "", qty: null, rate: null }];
  const total = sumOrdItemsAmount(rows);

  const update = (i: number, patch: Partial<OrdItem>) => {
    const base = Array.isArray(value) && value.length > 0
      ? value
      : [{ design: "", qty: null, rate: null }];
    onChange(base.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };
  const add = () => {
    const base = Array.isArray(value) && value.length > 0
      ? value
      : [{ design: "", qty: null, rate: null }];
    onChange([...base, { design: "", qty: null, rate: null }]);
  };
  const remove = (i: number) => {
    const base = Array.isArray(value) ? value : [];
    const next = base.filter((_, idx) => idx !== i);
    onChange(next);
  };

  return (
    <div className="space-y-2 rounded-md border border-input bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Total Amount:{" "}
          <span className="font-semibold text-foreground">
            ₹{total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={add}
          className="h-7 gap-1 text-xs"
        >
          <Plus className="h-3 w-3" /> Add item
        </Button>
      </div>

      <div className="hidden grid-cols-[1fr_90px_100px_110px_32px] gap-1.5 px-1 text-[10px] uppercase tracking-wider text-muted-foreground sm:grid">
        <div>Design</div>
        <div className="text-right">Quantity</div>
        <div className="text-right">Rate ₹</div>
        <div className="text-right">Amount ₹</div>
        <div />
      </div>

      <div className="space-y-1.5">
        {rows.map((r, i) => {
          const line = n(r?.qty) * n(r?.rate);
          return (
            <div key={i} className="grid grid-cols-[1fr_90px_100px_110px_32px] items-center gap-1.5">
              <SearchableSelect
                value={String(r.design ?? "")}
                onChange={(v) => update(i, { design: v })}
                options={designOptions}
                disabled={disabled}
                placeholder="Design"
              />
              <Input
                type="number"
                step="any"
                min={0}
                disabled={disabled}
                placeholder="Qty"
                value={r.qty === null || r.qty === undefined ? "" : String(r.qty)}
                onChange={(e) =>
                  update(i, { qty: e.target.value === "" ? null : parseFloat(e.target.value) })
                }
                className="h-9 text-right"
              />
              <Input
                type="number"
                step="any"
                min={0}
                disabled={disabled}
                placeholder="Rate"
                value={r.rate === null || r.rate === undefined ? "" : String(r.rate)}
                onChange={(e) =>
                  update(i, { rate: e.target.value === "" ? null : parseFloat(e.target.value) })
                }
                className="h-9 text-right"
              />
              <div className="h-9 rounded-md border border-dashed border-input bg-muted/30 px-2 text-right text-xs leading-9 tabular-nums text-muted-foreground">
                {line ? `₹${line.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "—"}
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={disabled || rows.length <= 1}
                onClick={() => remove(i)}
                className="h-8 w-8 text-muted-foreground hover:text-rose-600"
                title="Remove"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
