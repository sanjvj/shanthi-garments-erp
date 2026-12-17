import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";

export type ColourAlloc = { colour: string; kali: number | null };

export function sumAllocKali(allocs: ColourAlloc[] | null | undefined): number {
  if (!Array.isArray(allocs)) return 0;
  return allocs.reduce((s, a) => {
    const n = typeof a?.kali === "number" ? a.kali : parseFloat(String(a?.kali ?? ""));
    return s + (Number.isFinite(n) ? n : 0);
  }, 0);
}

export function ColourAllocationEditor({
  value,
  onChange,
  options,
  totalKali,
  disabled,
}: {
  value: ColourAlloc[] | null | undefined;
  onChange: (next: ColourAlloc[]) => void;
  options: string[];
  totalKali: number;
  disabled?: boolean;
}) {
  const rows = Array.isArray(value) ? value : [];
  const sum = sumAllocKali(rows);
  const remaining = totalKali - sum;
  const exceeds = sum > totalKali && totalKali > 0;

  const update = (i: number, patch: Partial<ColourAlloc>) => {
    const next = rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r));
    onChange(next);
  };
  const add = () => onChange([...rows, { colour: "", kali: null }]);
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-2 rounded-md border border-input bg-background p-3 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Total Kali:{" "}
          <span className="font-semibold text-foreground">{totalKali || 0}</span>
          {" · "}Allocated:{" "}
          <span className={exceeds ? "font-semibold text-rose-600" : "font-semibold text-foreground"}>
            {sum}
          </span>
          {" · "}Remaining:{" "}
          <span className={remaining < 0 ? "font-semibold text-rose-600" : "font-semibold text-emerald-700"}>
            {remaining}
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
          <Plus className="h-3 w-3" /> Add colour
        </Button>
      </div>

      {exceeds && (
        <div className="rounded-sm border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] text-rose-700">
          Allocated Kali exceeds Total Kali by {sum - totalKali}. Adjust before saving.
        </div>
      )}

      {rows.length === 0 ? (
        <div className="rounded-sm border border-dashed border-input bg-muted/20 px-3 py-2 text-center text-[11px] text-muted-foreground">
          No colours added yet. Click "Add colour" to allocate Kali per colour.
        </div>
      ) : (
        <div className="space-y-1.5">
          {rows.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <div className="flex-1">
                <SearchableSelect
                  value={String(r.colour ?? "")}
                  onChange={(v) => update(i, { colour: v })}
                  options={options}
                  disabled={disabled}
                  placeholder="Colour"
                />
              </div>
              <Input
                type="number"
                step="any"
                disabled={disabled}
                placeholder="Kali"
                value={r.kali === null || r.kali === undefined ? "" : String(r.kali)}
                onChange={(e) =>
                  update(i, { kali: e.target.value === "" ? null : parseFloat(e.target.value) })
                }
                className="h-9 w-24"
              />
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
          ))}
        </div>
      )}
    </div>
  );
}
