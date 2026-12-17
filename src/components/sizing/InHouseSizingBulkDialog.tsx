import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, Plus, Trash2 } from "lucide-react";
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
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ManageListButton } from "@/components/admin/ManageListButton";
import { OPTION_LISTS } from "@/lib/option-lists";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { findDuplicateCandidate } from "@/lib/cross-module-links";

const STATUS_OPTIONS = ["Work in Progress", "Finished"] as const;
type StatusOption = (typeof STATUS_OPTIONS)[number];

const REMARKS_FALLBACK = ["Match", "Unmatch"] as const;
const REMARKS_NONE = "__none__";

type Line = {
  id: string;
  colour: string;
  process: string;
  status: StatusOption;
  qty: string;
  rate: string;
  person: string;
  remarks: string;
};

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tableName: string;
  tableId: string;
  colourOptions: string[];
  processOptions: string[];
  personOptions: string[];
  remarksOptions?: string[];
  onSaved: () => void;
  mode?: "add" | "edit";
  editingRow?: { id: string; values: Record<string, unknown> } | null;
};

const newLine = (): Line => ({
  id: crypto.randomUUID(),
  colour: "",
  process: "",
  status: "Work in Progress",
  qty: "",
  rate: "",
  person: "",
  remarks: "",
});

const inr = (n: number) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

function deriveStatus(v: Record<string, unknown>): StatusOption {
  const explicit = String(v.status ?? "").trim();
  if (explicit === "Finished") return "Finished";
  if (explicit === "Work in Progress") return "Work in Progress";
  return v.finished ? "Finished" : "Work in Progress";
}

export function InHouseSizingBulkDialog({
  open,
  onOpenChange,
  tableName,
  tableId,
  colourOptions,
  processOptions,
  personOptions,
  remarksOptions,
  onSaved,
  mode = "add",
  editingRow = null,
}: Props) {
  const remarksOpts =
    remarksOptions && remarksOptions.length > 0
      ? remarksOptions
      : (REMARKS_FALLBACK as readonly string[]);
  const isEdit = mode === "edit" && !!editingRow;

  const [date, setDate] = useState<Date>(new Date());
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (isEdit && editingRow) {
      const v = editingRow.values as Record<string, unknown>;
      const dateStr = String(v.date ?? "").slice(0, 10);
      const [y, m, d] = dateStr.split("-").map(Number);
      setDate(y && m && d ? new Date(y, m - 1, d) : new Date());
      const qty = v.qty != null ? Number(v.qty) : 0;
      const sizing1 = Number(v.sizing1) || 0;
      const rate = qty > 0 && sizing1 > 0 ? sizing1 / qty : 0;
      setLines([
        {
          id: editingRow.id,
          colour: String(v.colour ?? ""),
          process: String(v.process ?? ""),
          status: deriveStatus(v),
          qty: v.qty != null ? String(v.qty) : "",
          rate: rate ? String(rate) : "",
          person: String(v.person ?? ""),
          remarks: String(v.remarks ?? ""),
        },
      ]);
      setSaving(false);
    } else {
      setDate(new Date());
      setLines([newLine()]);
      setSaving(false);
    }
  }, [open, isEdit, editingRow]);

  const totalBatchQty = useMemo(
    () => lines.reduce((s, l) => s + (Number(l.qty) || 0), 0),
    [lines],
  );

  const updateLine = (id: string, patch: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const addRow = () => setLines((prev) => [...prev, newLine()]);
  const removeRow = (id: string) =>
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.id !== id)));

  const getNextSortBase = async () => {
    const { data: last } = await supabase
      .from("data_rows")
      .select("sort_order")
      .eq("table_id", tableId)
      .order("sort_order", { ascending: false })
      .limit(1);
    return ((last?.[0]?.sort_order as number | undefined) ?? 0) + 1;
  };

  const buildLineValues = (l: Line, base: Record<string, unknown> = {}) => {
    const qty = Number(l.qty) || 0;
    const rate = Number(l.rate) || 0;
    const sizing1 = qty * rate;
    const nowIso = new Date().toISOString();
    const next: Record<string, unknown> = {
      ...base,
      out_type: "In-House",
      source: "In-House",
      colour: l.colour,
      process: l.process,
      qty,
      rate,
      person: l.person,
      remarks: l.remarks,
      status: l.status,
    };
    if (sizing1 > 0) {
      next.sizing1 = sizing1;
      if (!base.sizing1_at) next.sizing1_at = nowIso;
    }
    if (l.status === "Finished") {
      next.finished = qty > 0 ? qty : true;
      next.finished_at = nowIso;
    } else {
      next.finished = false;
      next.finished_at = null;
    }
    return next;
  };

  const handleSubmit = async () => {
    if (!date) return toast.error("Date is required");
    const dateStr = format(date, "yyyy-MM-dd");

    if (isEdit && editingRow) {
      const l = lines[0];
      if (!l) return;
      if (!l.colour.trim()) return toast.error("Colour is required");
      if (!((Number(l.qty) || 0) > 0))
        return toast.error("Quantity must be greater than 0");
      const baseValues = editingRow.values as Record<string, unknown>;
      const nextValues = buildLineValues(l, { ...baseValues, date: dateStr });
      setSaving(true);
      const { error } = await supabase
        .from("data_rows")
        .update({ values: nextValues } as never)
        .eq("id", editingRow.id);
      setSaving(false);
      if (error) return toast.error(error.message);
      toast.success("Entry updated");
      onSaved();
      onOpenChange(false);
      return;
    }

    const valid = lines.filter(
      (l) =>
        l.colour.trim() !== "" ||
        l.process.trim() !== "" ||
        (Number(l.qty) || 0) > 0 ||
        (Number(l.rate) || 0) > 0,
    );
    if (valid.length === 0) return toast.error("Add at least one line item");
    for (const l of valid) {
      if (!l.colour.trim()) return toast.error("Each row needs a Colour");
      if (!((Number(l.qty) || 0) > 0))
        return toast.error("Each row needs a Quantity greater than 0");
    }

    // Duplicate detection on (date, colour, qty) for In-House sizing rows.
    const { data: existingRaw } = await supabase
      .from("data_rows")
      .select("id,values")
      .eq("table_id", tableId)
      .limit(2000);
    const existing = (existingRaw ?? []).map((r) => ({
      id: r.id as string,
      values: (r.values ?? {}) as Record<string, unknown>,
    }));
    const sizingExisting = existing.filter(
      (r) => String(r.values.source ?? r.values.out_type ?? "") !== "Out-Source",
    );
    const dupes: string[] = [];
    for (const l of valid) {
      const qty = Number(l.qty) || 0;
      const dup = findDuplicateCandidate(sizingExisting, {
        date: dateStr,
        colour: l.colour,
        qty,
      });
      if (dup) dupes.push(`${l.colour} · ${qty} K`);
    }
    if (dupes.length > 0) {
      const ok = window.confirm(
        `Identical Sizing ${
          dupes.length === 1 ? "entry already exists" : "entries already exist"
        } for ${dateStr}:\n\n${dupes.join("\n")}\n\nSave anyway?`,
      );
      if (!ok) return;
    }

    setSaving(true);
    const baseSort = await getNextSortBase();
    const baseSno = existing.length;
    const payload = valid.map((l, i) => ({
      table_id: tableId,
      sort_order: baseSort + i,
      values: {
        ...buildLineValues(l),
        date: dateStr,
        sno: String(baseSno + i + 1),
      } as Record<string, unknown>,
    }));

    const { error } = await supabase.from("data_rows").insert(payload as never);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(
      `Added ${payload.length} ${payload.length === 1 ? "entry" : "entries"}`,
    );
    onSaved();
    onOpenChange(false);
  };

  const submitLabel = saving
    ? "Saving…"
    : isEdit
      ? "Save Changes"
      : `Submit (${lines.filter((l) => (Number(l.qty) || 0) > 0).length || lines.length} ${
          lines.length === 1 ? "row" : "rows"
        })`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl font-[Poppins] sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="font-[Poppins] text-lg font-semibold">
            {isEdit ? "Edit In-House Sizing Entry" : "Add In-House Sizing Entry"} — {tableName}
          </DialogTitle>
          <DialogDescription className="font-[Poppins]">
            {isEdit
              ? "Update this sizing row."
              : "Add one or more sizing rows for today's batch."}
          </DialogDescription>
        </DialogHeader>

        {/* Header: Date + Batch total */}
        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground">
                Date
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "h-9 w-full justify-start text-left font-normal",
                      !date && "text-muted-foreground",
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {date ? format(date, "dd MMM yyyy") : "Pick a date"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date}
                    onSelect={(d) => d && setDate(d)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="rounded-md border border-border bg-card px-4 py-2 text-right">
              <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Total Batch Qty
              </div>
              <div className="text-3xl font-semibold tabular-nums text-primary">
                {inr(totalBatchQty)}
              </div>
            </div>
          </div>
        </div>

        {/* Sizing grid */}
        <div className="overflow-x-auto">
          <div className="space-y-3 md:min-w-[640px]">
            {lines.map((l) => {
              const total = (Number(l.qty) || 0) * (Number(l.rate) || 0);
              const canRemove = lines.length > 1;
              return (
                <div
                  key={l.id}
                  className="space-y-2 rounded-md border border-border/60 bg-card/40 p-2"
                >
                  {/* Line 1: Colour | Yellow List | Status | Qty */}
                  <div className="md:grid md:grid-cols-[1fr_140px_140px_100px] md:items-end md:gap-2">
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground">
                        Colour
                      </Label>
                      <SearchableSelect
                        value={l.colour}
                        onChange={(v) => updateLine(l.id, { colour: v })}
                        options={colourOptions}
                        placeholder="Colour"
                        listId={OPTION_LISTS.colours}
                        listTitle="Colours"
                      />
                    </div>
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground">
                        Process
                      </Label>
                      <SearchableSelect
                        value={l.process}
                        onChange={(v) => updateLine(l.id, { process: v })}
                        options={processOptions}
                        placeholder="Process"
                        listId={OPTION_LISTS.dyeProcess}
                        listTitle="Process"
                      />
                    </div>
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground">
                        Status
                      </Label>
                      <Select
                        value={l.status}
                        onValueChange={(v) =>
                          updateLine(l.id, { status: v as StatusOption })
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:text-right">
                        Qty
                      </Label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={l.qty}
                        onChange={(e) => updateLine(l.id, { qty: e.target.value })}
                        placeholder="0"
                        className="h-9 text-right tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Line 2: Rate/Kettu | Total | Person | Remarks | 🗑 */}
                  <div className="md:grid md:grid-cols-[120px_110px_1fr_1fr_36px] md:items-end md:gap-2">
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:text-right">
                        Rate / Kettu
                      </Label>
                      <Input
                        type="number"
                        inputMode="decimal"
                        value={l.rate}
                        onChange={(e) => updateLine(l.id, { rate: e.target.value })}
                        placeholder="0"
                        className="h-9 text-right tabular-nums"
                      />
                    </div>
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:text-right">
                        Total
                      </Label>
                      <div className="flex h-9 items-center justify-end rounded-md border border-border bg-muted/40 px-3 text-sm font-medium tabular-nums text-foreground">
                        {inr(total)}
                      </div>
                    </div>
                    <div className="mb-1 md:mb-0">
                      <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground">
                        Person
                      </Label>
                      <SearchableSelect
                        value={l.person}
                        onChange={(v) => updateLine(l.id, { person: v })}
                        options={personOptions}
                        placeholder="Assign…"
                        listId={OPTION_LISTS.staff}
                        listTitle="Staff"
                      />
                    </div>
                    <div className="mb-1 md:mb-0">
                      <div className="mb-1 flex items-center justify-between gap-1">
                        <Label className="block text-[10px] font-medium uppercase text-muted-foreground">
                          Remarks
                        </Label>
                        <ManageListButton listId={OPTION_LISTS.remarksSizing} title="Sizing Remarks" className="h-5 w-5" />
                      </div>
                      <Select
                        value={l.remarks ? l.remarks : REMARKS_NONE}
                        onValueChange={(v) =>
                          updateLine(l.id, {
                            remarks: v === REMARKS_NONE ? "" : v,
                          })
                        }
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="—" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem
                            value={REMARKS_NONE}
                            className="text-muted-foreground"
                          >
                            —
                          </SelectItem>
                          {remarksOpts.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {!isEdit ? (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={!canRemove}
                          onClick={() => removeRow(l.id)}
                          className="h-9 w-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label="Remove row"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <div className="hidden md:block" />
                    )}
                  </div>
                </div>
              );
            })}

            {!isEdit && (
              <Button
                type="button"
                variant="outline"
                onClick={addRow}
                className="w-full border-dashed font-[Poppins]"
              >
                <Plus className="mr-1 h-4 w-4" />
                Add Row
              </Button>
            )}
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
            disabled={saving}
            className="font-[Poppins]"
          >
            {submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
