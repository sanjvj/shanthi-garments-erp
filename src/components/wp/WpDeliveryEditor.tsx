import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ManageListButton } from "@/components/admin/ManageListButton";
import { supabase } from "@/integrations/supabase/client";
import { OPTION_LISTS, OPTION_LIST_TITLES } from "@/lib/option-lists";

/** One physical saree's standard length. Goal metres = goalSarees × STD_M_PER_SAREE. */
export const STD_M_PER_SAREE = 5.4;

export type DeliverySet = {
  type?: string;
  mode?: "sarees" | "metre";
  /** Metre-per-saree for this row. Defaults to 5.40. */
  meter_per_saree?: number | null;
  /** Sarees the weaver brought in this row. */
  sarees: number | null;
  /** Cached total metres (sarees × meter_per_saree). */
  meter: number | null;
};

function num(v: unknown): number {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

function rowMeter(r: DeliverySet | undefined | null): number {
  if (!r) return 0;
  const sarees = num(r.sarees);
  const mps = num(r.meter_per_saree) || STD_M_PER_SAREE;
  if (sarees > 0) return sarees * mps;
  return num(r.meter);
}

export function sumDeliveryMeter(rows: DeliverySet[] | null | undefined): number {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((s, r) => s + rowMeter(r), 0);
}

export function sumDeliveryRawSarees(rows: DeliverySet[] | null | undefined): number {
  if (!Array.isArray(rows)) return 0;
  return rows.reduce((s, r) => s + num(r?.sarees), 0);
}

/** Equivalent sarees toward goal: totalMetres / 5.40 */
export function sumDeliverySarees(rows: DeliverySet[] | null | undefined): number {
  const total = sumDeliveryMeter(rows);
  if (total <= 0) return 0;
  return Math.round((total / STD_M_PER_SAREE) * 100) / 100;
}

function useSareeMetreOptions() {
  return useQuery({
    queryKey: ["option_values", OPTION_LISTS.sareeMetres],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("option_values")
        .select("value, sort_order, is_active")
        .eq("list_id", OPTION_LISTS.sareeMetres)
        .eq("is_active", true)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []).map((r) => String(r.value));
    },
  });
}

export function WpDeliveryEditor({
  value,
  onChange,
  disabled,
}: {
  value: DeliverySet[] | null | undefined;
  onChange: (next: DeliverySet[]) => void;
  disabled?: boolean;
}) {
  const rows = Array.isArray(value) ? value : [];
  const totalMeter = sumDeliveryMeter(rows);
  const equivSarees = sumDeliverySarees(rows);
  const rawSarees = sumDeliveryRawSarees(rows);

  const { data: metreOpts = [] } = useSareeMetreOptions();
  const fallback = metreOpts.length > 0 ? metreOpts : [String(STD_M_PER_SAREE)];

  const update = (i: number, patch: Partial<DeliverySet>) => {
    const base = rows.length > 0 ? rows : [{ sarees: null, meter_per_saree: STD_M_PER_SAREE, meter: null } as DeliverySet];
    onChange(
      base.map((r, idx) => {
        if (idx !== i) return r;
        const merged: DeliverySet = { ...r, ...patch };
        merged.meter = rowMeter(merged);
        return merged;
      }),
    );
  };
  const add = () =>
    onChange([
      ...(rows.length > 0 ? rows : [{ sarees: null, meter_per_saree: STD_M_PER_SAREE, meter: null } as DeliverySet]),
      { sarees: null, meter_per_saree: STD_M_PER_SAREE, meter: null },
    ]);
  const remove = (i: number) => onChange(rows.filter((_, idx) => idx !== i));

  const displayRows: DeliverySet[] =
    rows.length > 0
      ? rows
      : [{ sarees: null, meter_per_saree: STD_M_PER_SAREE, meter: null }];

  return (
    <div className="space-y-2 rounded-md border border-input bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
          Deliveries · <span className="font-semibold text-foreground">{rawSarees} pcs</span> ·{" "}
          <span className="font-semibold text-foreground">{totalMeter.toFixed(2)} m</span> ·{" "}
          <span className="font-semibold text-foreground">{equivSarees} equiv sarees</span>{" "}
          <span className="text-muted-foreground">(@ {STD_M_PER_SAREE} m)</span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={add}
          className="h-7 gap-1 text-xs"
        >
          <Plus className="h-3 w-3" /> Add entry
        </Button>
      </div>

      <div className="space-y-1.5">
        <div className="grid grid-cols-[1fr_1fr_32px] gap-1.5 px-1 text-[10px] uppercase tracking-wider text-muted-foreground">
          <div>No. of Sarees</div>
          <div className="flex items-center gap-1">
            <span>Metres (per saree)</span>
            <ManageListButton
              listId={OPTION_LISTS.sareeMetres}
              title={OPTION_LIST_TITLES[OPTION_LISTS.sareeMetres]}
              className="!h-5 !w-5"
            />
          </div>
          <div />
        </div>

        {displayRows.map((r, i) => {
          const sarees = num(r.sarees);
          const mps = num(r.meter_per_saree) || STD_M_PER_SAREE;
          const total = sarees * mps;
          const currentVal =
            r.meter_per_saree === null || r.meter_per_saree === undefined
              ? ""
              : String(r.meter_per_saree);
          const optionList = currentVal && !fallback.includes(currentVal)
            ? [...fallback, currentVal]
            : fallback;
          return (
            <div key={i} className="space-y-1 rounded-sm border border-input bg-muted/10 p-1.5">
              <div className="grid grid-cols-[1fr_1fr_32px] items-center gap-1.5">
                <Input
                  type="number"
                  step="any"
                  disabled={disabled}
                  placeholder="Sarees"
                  value={r.sarees === null || r.sarees === undefined ? "" : String(r.sarees)}
                  onChange={(e) =>
                    update(i, { sarees: e.target.value === "" ? null : parseFloat(e.target.value) })
                  }
                  className="h-9 text-right"
                />
                <Select
                  disabled={disabled}
                  value={currentVal}
                  onValueChange={(v) =>
                    update(i, { meter_per_saree: v === "" ? null : parseFloat(v) })
                  }
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Metres" />
                  </SelectTrigger>
                  <SelectContent>
                    {optionList.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
              {total > 0 && (
                <div className="px-1 text-[10px] text-muted-foreground">
                  = {total.toFixed(2)} m · {(total / STD_M_PER_SAREE).toFixed(2)} equiv sarees
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

