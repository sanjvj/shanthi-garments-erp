import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { usePakkalTypes } from "@/hooks/use-pakkal-types";

export type PakkalDetail = {
  yarn: string;
  count?: number | null;
  meter: number | null;
  rate?: number | null;
};

function toCount(c: unknown): number {
  const n = typeof c === "number" ? c : parseFloat(String(c ?? ""));
  return Number.isFinite(n) && n > 0 ? n : 1;
}
function toMeter(m: unknown): number {
  const n = typeof m === "number" ? m : parseFloat(String(m ?? ""));
  return Number.isFinite(n) ? n : 0;
}
function toRate(r: unknown): number {
  const n = typeof r === "number" ? r : parseFloat(String(r ?? ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Sum of total metres across rows (count × metre per set). */
export function sumPakkalMeter(rows: PakkalDetail[] | null | undefined): number {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((s, r) => s + toCount(r?.count) * toMeter(r?.meter), 0);
}

/** Pre-GST subtotal across rows (count × rate per row). Used for Supplier entries. */
export function sumPakkalSubtotal(rows: PakkalDetail[] | null | undefined): number {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((s, r) => s + toCount(r?.count) * toRate(r?.rate), 0);
}

export function PakkalDetailsEditor({
  value,
  onChange,
  options,
  disabled,
  withRate = false,
}: {
  value: PakkalDetail[] | null | undefined;
  onChange: (next: PakkalDetail[]) => void;
  options?: string[];
  disabled?: boolean;
  /** When true, render a Rate column and per-row money total. */
  withRate?: boolean;
}) {
  const rows = Array.isArray(value) ? value : [];
  const totalMeter = sumPakkalMeter(rows);
  const subtotal = sumPakkalSubtotal(rows);
  const { data: dynamicOptions } = usePakkalTypes();
  const yarnOptions = options ?? dynamicOptions ?? [];

  const update = (i: number, patch: Partial<PakkalDetail>) => {
    onChange(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  };
  const add = () => {
    const firstMeter = rows.length > 0 ? rows[0]?.meter ?? null : null;
    const firstRate = rows.length > 0 ? rows[0]?.rate ?? null : null;
    onChange([...rows, { yarn: "", count: 1, meter: firstMeter, rate: withRate ? firstRate : null }]);
  };
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));

  const gridCols = withRate
    ? "grid-cols-[1fr_60px_80px_80px_90px_32px]"
    : "grid-cols-[1fr_70px_90px_90px_32px]";

  return (
    <div className="space-y-2 rounded-md border border-input bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>
            Total Metres:{" "}
            <span className="font-semibold text-foreground">{totalMeter || 0}</span>
          </span>
          {withRate ? (
            <span>
              Subtotal:{" "}
              <span className="font-semibold text-foreground">
                ₹{subtotal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </span>
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={add}
          className="h-7 gap-1 text-xs"
        >
          <Plus className="h-3 w-3" /> Add Pakkal
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-sm border border-dashed border-input bg-muted/20 px-3 py-2 text-center text-[11px] text-muted-foreground">
          No Pakkal entries yet. Click "Add Pakkal" to add name, count{withRate ? ", metre and rate" : " and metre per set"}.
        </div>
      ) : (
        <>
          <div className={`hidden ${gridCols} gap-1.5 px-1 text-[10px] uppercase tracking-wider text-muted-foreground sm:grid`}>
            <div>Pakkal Name</div>
            <div className="text-right">Count</div>
            <div className="text-right">Metre / set</div>
            {withRate ? <div className="text-right">Rate ₹</div> : null}
            <div className="text-right">{withRate ? "Line ₹" : "Total (m)"}</div>
            <div />
          </div>
          <div className="space-y-1.5">
            {rows.map((r, i) => {
              const meterTotal = toCount(r?.count) * toMeter(r?.meter);
              const lineAmt = toCount(r?.count) * toRate(r?.rate);
              return (
                <div key={i} className={`grid ${gridCols} items-center gap-1.5`}>
                  <SearchableSelect
                    value={String(r.yarn ?? "")}
                    onChange={(v) => update(i, { yarn: v })}
                    options={yarnOptions}
                    disabled={disabled}
                    placeholder="Pakkal name"
                  />
                  <Input
                    type="number"
                    step="any"
                    min={1}
                    disabled={disabled}
                    placeholder="Count"
                    value={r.count === null || r.count === undefined ? "" : String(r.count)}
                    onChange={(e) =>
                      update(i, {
                        count: e.target.value === "" ? null : parseFloat(e.target.value),
                      })
                    }
                    className="h-9 text-right"
                  />
                  <Input
                    type="number"
                    step="any"
                    disabled={disabled}
                    placeholder="Metre"
                    value={r.meter === null || r.meter === undefined ? "" : String(r.meter)}
                    onChange={(e) =>
                      update(i, {
                        meter: e.target.value === "" ? null : parseFloat(e.target.value),
                      })
                    }
                    className="h-9 text-right"
                  />
                  {withRate ? (
                    <Input
                      type="number"
                      step="any"
                      min={0}
                      disabled={disabled}
                      placeholder="Rate"
                      value={r.rate === null || r.rate === undefined ? "" : String(r.rate)}
                      onChange={(e) =>
                        update(i, {
                          rate: e.target.value === "" ? null : parseFloat(e.target.value),
                        })
                      }
                      className="h-9 text-right"
                    />
                  ) : null}
                  <div className="h-9 rounded-md border border-dashed border-input bg-muted/30 px-2 text-right text-xs leading-9 tabular-nums text-muted-foreground">
                    {withRate
                      ? lineAmt
                        ? `₹${lineAmt.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
                        : "—"
                      : meterTotal || 0}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    disabled={disabled}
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
        </>
      )}
    </div>
  );
}
