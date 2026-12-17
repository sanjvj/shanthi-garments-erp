import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import {
  TABLE_IDS,
  findDuplicateCandidate,
  useUpstreamDyingRows,
  type LinkedRow,
} from "@/lib/cross-module-links";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
};

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : 0;
};
const inr = (n: number) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

/**
 * Sizing entry that pulls a Dyeing master row as its source.
 * Stamps source_module/source_row_id so the link survives across modules.
 */
export function SizingEntryDialog({ open, onOpenChange, onSaved }: Props) {
  const { data: upstream = [], isLoading } = useUpstreamDyingRows(60);

  const [pickedId, setPickedId] = useState<string>("");
  const [yellowList, setYellowList] = useState<string>("");
  const [person, setPerson] = useState<string>("");
  const [overrideQty, setOverrideQty] = useState<string>("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setPickedId("");
      setYellowList("");
      setPerson("");
      setOverrideQty("");
      setSaving(false);
    }
  }, [open]);

  const picked: LinkedRow | undefined = useMemo(
    () => upstream.find((r) => r.id === pickedId),
    [upstream, pickedId],
  );

  const optionLabel = (r: LinkedRow) => {
    let d = r.date;
    try {
      d = format(parseISO(r.date), "dd/MM");
    } catch {
      /* noop */
    }
    return `${d} · ${r.colour} · ${r.process || "—"} · ${inr(r.qty)} K`;
  };

  const labelToRow = useMemo(() => {
    const m = new Map<string, LinkedRow>();
    for (const r of upstream) m.set(optionLabel(r), r);
    return m;
  }, [upstream]);

  const options = Array.from(labelToRow.keys());
  const selectedLabel = picked ? optionLabel(picked) : "";

  const handleSubmit = async () => {
    if (!picked) {
      toast.error("Pick a Dyeing entry to link");
      return;
    }
    const qty = overrideQty.trim() === "" ? picked.qty : num(overrideQty);
    if (!(qty > 0)) {
      toast.error("Qty must be greater than 0");
      return;
    }

    setSaving(true);

    // Duplicate check: scan existing sizing rows for same (date, colour, qty)
    const { data: existing, error: fetchErr } = await supabase
      .from("data_rows")
      .select("id,values")
      .eq("table_id", TABLE_IDS.size)
      .limit(2000);
    if (fetchErr) {
      setSaving(false);
      toast.error(fetchErr.message);
      return;
    }
    const dup = findDuplicateCandidate(
      (existing ?? []).map((r) => ({
        id: r.id as string,
        values: (r.values ?? {}) as Record<string, unknown>,
      })),
      { date: picked.date, colour: picked.colour, qty },
    );
    if (dup) {
      const v = (dup.values ?? {}) as Record<string, unknown>;
      const ok = window.confirm(
        `A Sizing entry already exists for ${picked.date} · ${picked.colour} · ${qty} K` +
          (v.source_row_id ? " (already linked)" : "") +
          ".\n\nSave another anyway?",
      );
      if (!ok) {
        setSaving(false);
        return;
      }
    }

    // Already-linked check across all sizing rows
    const alreadyLinked = (existing ?? []).find(
      (r) =>
        ((r.values ?? {}) as Record<string, unknown>).source_row_id ===
        picked.id,
    );
    if (alreadyLinked) {
      const ok = window.confirm(
        "This Dyeing entry is already linked to a Sizing row. Add another link anyway?",
      );
      if (!ok) {
        setSaving(false);
        return;
      }
    }

    const { data: last } = await supabase
      .from("data_rows")
      .select("sort_order")
      .eq("table_id", TABLE_IDS.size)
      .order("sort_order", { ascending: false })
      .limit(1);
    const nextSort = ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1;

    const sno = ((existing ?? []).length + 1).toString();

    const values: Record<string, unknown> = {
      sno,
      date: picked.date,
      colour: picked.colour,
      qty,
      yellow_list: yellowList.trim(),
      source: "In-House",
      person: person.trim(),
      source_module: "dye",
      source_row_id: picked.id,
    };

    const { error } = await supabase
      .from("data_rows")
      .insert({ table_id: TABLE_IDS.size, sort_order: nextSort, values: values as never });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Sizing entry linked to Dyeing");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl font-[Poppins]">
        <DialogHeader>
          <DialogTitle className="font-[Poppins] text-lg font-semibold">
            Add Sizing Entry — from Dyeing
          </DialogTitle>
          <DialogDescription className="font-[Poppins]">
            Pick the source Dyeing entry. Date, colour and qty are inherited so
            the same batch is never typed twice.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-muted-foreground">
              Source Dyeing Entry
            </Label>
            <SearchableSelect
              value={selectedLabel}
              onChange={(v) => setPickedId(labelToRow.get(v)?.id ?? "")}
              options={options}
              placeholder={
                isLoading
                  ? "Loading…"
                  : options.length === 0
                    ? "No recent In-House Dyeing entries"
                    : "Search by date / colour / process…"
              }
              searchPlaceholder="Type colour, date or process…"
            />
          </div>

          {picked && (
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <Field label="Date" value={picked.date} />
                <Field label="Colour" value={picked.colour} />
                <Field label="Process" value={picked.process || "—"} />
                <Field label="Dyed Qty" value={`${inr(picked.qty)} K`} />
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label className="block text-[10px] font-medium uppercase text-muted-foreground">
                Sizing Qty {picked && (
                  <span className="opacity-60">(default {inr(picked.qty)})</span>
                )}
              </Label>
              <Input
                type="number"
                inputMode="decimal"
                value={overrideQty}
                onChange={(e) => setOverrideQty(e.target.value)}
                placeholder={picked ? String(picked.qty) : "0"}
                className="h-9 text-right tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <Label className="block text-[10px] font-medium uppercase text-muted-foreground">
                Yellow List No.
              </Label>
              <Input
                value={yellowList}
                onChange={(e) => setYellowList(e.target.value)}
                placeholder="e.g. YL-123"
                className="h-9"
              />
            </div>
            <div className="space-y-1">
              <Label className="block text-[10px] font-medium uppercase text-muted-foreground">
                Person
              </Label>
              <Input
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="Optional"
                className="h-9"
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="font-[Poppins]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={saving || !picked}
            className={cn("font-[Poppins]")}
          >
            {saving ? "Saving…" : "Link & Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 text-sm font-medium text-foreground tabular-nums">
        {value}
      </div>
    </div>
  );
}
