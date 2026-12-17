import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type Deduction = {
  reason?: string;
  amount: number | null;
};

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

export function sumDeductions(rows: Deduction[] | null | undefined): number {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((s, r) => s + num(r?.amount), 0);
}

export function WpDeductionsEditor({
  value,
  onChange,
  disabled,
}: {
  value: Deduction[] | null | undefined;
  onChange: (next: Deduction[]) => void;
  disabled?: boolean;
}) {
  const rows = Array.isArray(value) ? value : [];
  const total = sumDeductions(rows);

  const update = (i: number, patch: Partial<Deduction>) => {
    const base = rows.length > 0 ? rows : [{ reason: "", amount: null } as Deduction];
    onChange(base.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };
  const add = () =>
    onChange([
      ...(rows.length > 0 ? rows : [{ reason: "", amount: null } as Deduction]),
      { reason: "", amount: null },
    ]);
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));

  const displayRows: Deduction[] = rows.length > 0 ? rows : [{ reason: "", amount: null }];

  return (
    <div className="space-y-2 rounded-md border border-input bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Deductions ·{" "}
          <span className="font-semibold text-foreground">
            ₹{Math.round(total).toLocaleString("en-IN")}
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
          <Plus className="h-3 w-3" /> Add deduction
        </Button>
      </div>

      <div className="space-y-1.5">
        {displayRows.map((r, i) => (
          <div
            key={i}
            className="grid grid-cols-[1fr_120px_32px] items-center gap-1.5 rounded-sm border border-input bg-muted/10 p-1.5"
          >
            <Input
              type="text"
              disabled={disabled}
              placeholder="Reason (e.g. Advance, Damage)"
              value={r.reason ?? ""}
              onChange={(e) => update(i, { reason: e.target.value })}
              className="h-9"
            />
            <Input
              type="number"
              step="any"
              disabled={disabled}
              placeholder="Amount"
              value={r.amount === null || r.amount === undefined ? "" : String(r.amount)}
              onChange={(e) =>
                update(i, { amount: e.target.value === "" ? null : parseFloat(e.target.value) })
              }
              className="h-9 text-right"
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={disabled || (rows.length === 0 && i === 0)}
              onClick={() => remove(i)}
              className="h-8 w-8 text-muted-foreground hover:text-rose-600"
              title="Remove"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}

