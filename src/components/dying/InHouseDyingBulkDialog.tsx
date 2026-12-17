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
import { STATUS_OPTIONS, deriveStatus, type StatusOption } from "./DyingStatusView";

type Line = {
  id: string;
  process: string;
  colour: string;
  qty: string;
  rate: string;
  status: StatusOption;
  person: string;
  remarks: string;
};

type SubProcess = "boiling" | "dying";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tableName: string;
  tableId: string;
  processOptions: string[];
  colourOptions: string[];
  personOptions: string[];
  remarksOptions?: string[];
  onSaved: () => void;
  mode?: "add" | "edit";
  editingRow?: { id: string; values: Record<string, unknown> } | null;
};

const REMARKS_FALLBACK = ["Match", "Unmatch"] as const;
const REMARKS_NONE = "__none__";

const newLine = (): Line => ({
  id: crypto.randomUUID(),
  process: "",
  colour: "",
  qty: "",
  rate: "",
  status: "Work in Progress",
  person: "",
  remarks: "",
});

const inr = (n: number) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function InHouseDyingBulkDialog({
  open,
  onOpenChange,
  tableName,
  tableId,
  processOptions,
  colourOptions,
  personOptions,
  remarksOptions,
  onSaved,
  mode = "add",
  editingRow = null,
}: Props) {
  const remarksOpts = remarksOptions && remarksOptions.length > 0 ? remarksOptions : (REMARKS_FALLBACK as readonly string[]);
  const isEdit = mode === "edit" && !!editingRow;
  const [subProcess, setSubProcess] = useState<SubProcess>("boiling");
  const [date, setDate] = useState<Date>(new Date());

  // Boiling state
  const [boilQty, setBoilQty] = useState("");
  const [boilRate, setBoilRate] = useState("");
  const [boilStatus, setBoilStatus] = useState<StatusOption>("Work in Progress");
  const [boilPerson, setBoilPerson] = useState("");
  const [boilRemarks, setBoilRemarks] = useState<string>("");

  // Dying state
  const [lines, setLines] = useState<Line[]>([newLine()]);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (isEdit && editingRow) {
      const v = editingRow.values as Record<string, unknown>;
      const dateStr = String(v.date ?? "").slice(0, 10);
      const [y, m, d] = dateStr.split("-").map(Number);
      setDate(y && m && d ? new Date(y, m - 1, d) : new Date());
      const isBoiling =
        String(v.main_category ?? "").toLowerCase() === "boiling";
      setSubProcess(isBoiling ? "boiling" : "dying");
      if (isBoiling) {
        setBoilQty(v.qty != null ? String(v.qty) : "");
        setBoilRate(v.rate != null ? String(v.rate) : "");
        setBoilStatus(deriveStatus(v));
        setBoilPerson(String(v.person ?? ""));
        setBoilRemarks(String(v.remarks ?? ""));
        setLines([newLine()]);
      } else {
        setBoilQty("");
        setBoilRate("");
        setBoilStatus("Work in Progress");
        setBoilPerson("");
        setBoilRemarks("");
        setLines([
          {
            id: editingRow.id,
            process: String(v.process ?? ""),
            colour: String(v.colour ?? ""),
            qty: v.qty != null ? String(v.qty) : "",
            rate: v.rate != null ? String(v.rate) : "",
            status: deriveStatus(v),
            person: String(v.person ?? ""),
            remarks: String(v.remarks ?? ""),
          },
        ]);
      }
      setSaving(false);
    } else {
      setSubProcess("boiling");
      setDate(new Date());
      setBoilQty("");
      setBoilRate("");
      setBoilStatus("Work in Progress");
      setBoilPerson("");
      setBoilRemarks("");
      setLines([newLine()]);
      setSaving(false);
    }
  }, [open, isEdit, editingRow]);

  const switchTab = (next: SubProcess) => {
    if (next === subProcess) return;
    if (isEdit) {
      // Carry over qty/rate so user doesn't lose typed values.
      if (next === "boiling") {
        const l = lines[0];
        if (l) {
          setBoilQty(l.qty);
          setBoilRate(l.rate);
        }
      } else {
        setLines([
          {
            id: editingRow?.id ?? crypto.randomUUID(),
            process: "",
            colour: "",
            qty: boilQty,
            rate: boilRate,
            status: boilStatus,
            person: boilPerson,
            remarks: boilRemarks,
          },
        ]);
      }
      setSubProcess(next);
      return;
    }
    // Clear the tab we're leaving so values don't bleed across submissions.
    if (next === "boiling") {
      setLines([newLine()]);
    } else {
      setBoilQty("");
      setBoilRate("");
    }
    setSubProcess(next);
  };

  const boilTotal = (Number(boilQty) || 0) * (Number(boilRate) || 0);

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

  const handleSubmit = async () => {
    if (!date) {
      toast.error("Date is required");
      return;
    }

    const dateStr = format(date, "yyyy-MM-dd");

    // ---- EDIT MODE ----
    if (isEdit && editingRow) {
      const baseValues = editingRow.values as Record<string, unknown>;
      let nextValues: Record<string, unknown>;
      if (subProcess === "boiling") {
        const qty = Number(boilQty) || 0;
        const rate = Number(boilRate) || 0;
        if (!(qty > 0)) return toast.error("Quantity must be greater than 0");
        if (rate < 0) return toast.error("Rate cannot be negative");
        nextValues = {
          ...baseValues,
          date: dateStr,
          out_type: "In-House",
          main_category: "Boiling",
          qty,
          rate,
          line_total: qty * rate,
        };
        // Boiling rows don't carry process/colour/status/person/remarks — strip if present.
        delete nextValues.process;
        delete nextValues.colour;
        delete nextValues.status;
        delete nextValues.person;
        delete nextValues.remarks;
        delete nextValues.finished;
        delete nextValues.finished_at;
      } else {
        const l = lines[0];
        if (!l) return;
        if (!l.process) return toast.error("Process is required");
        if (!l.colour.trim()) return toast.error("Colour is required");
        const qty = Number(l.qty) || 0;
        const rate = Number(l.rate) || 0;
        if (!(qty > 0)) return toast.error("Quantity must be greater than 0");
        const prevMain = String(baseValues.main_category ?? "");
        const nextMain =
          prevMain && prevMain.toLowerCase() !== "boiling" ? prevMain : "Dyeing";
        const lineStatus: StatusOption = l.status;
        const lineProcess = l.process;
        nextValues = {
          ...baseValues,
          date: dateStr,
          out_type: "In-House",
          main_category: nextMain,
          process: lineProcess,
          colour: l.colour,
          qty,
          rate,
          line_total: qty * rate,
          status: lineStatus,
          person: l.person,
          remarks: l.remarks,
          ...(lineStatus === "Finished"
            ? { finished: qty, finished_at: new Date().toISOString() }
            : {}),
        };
      }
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



    // Fetch existing rows once for duplicate detection.
    const { data: existingRows } = await supabase
      .from("data_rows")
      .select("id,values")
      .eq("table_id", tableId)
      .limit(2000);
    const existing = (existingRows ?? []).map((r) => ({
      id: r.id as string,
      values: (r.values ?? {}) as Record<string, unknown>,
    }));

    if (subProcess === "boiling") {
      const qty = Number(boilQty) || 0;
      const rate = Number(boilRate) || 0;
      if (!(qty > 0)) return toast.error("Quantity must be greater than 0");
      if (rate < 0) return toast.error("Rate cannot be negative");

      const dup = findDuplicateCandidate(
        existing.filter(
          (r) =>
            r.values.out_type === "In-House" &&
            r.values.main_category === "Boiling",
        ),
        { date: dateStr, qty },
      );
      if (dup) {
        const ok = window.confirm(
          `A Boiling entry already exists for ${dateStr} with qty ${qty}. Save another anyway?`,
        );
        if (!ok) return;
      }

      setSaving(true);
      const baseSort = await getNextSortBase();
      const { error } = await supabase.from("data_rows").insert([
        {
          table_id: tableId,
          sort_order: baseSort,
          values: {
            date: dateStr,
            out_type: "In-House",
            main_category: "Boiling",
            qty,
            rate,
            line_total: qty * rate,
          },
        },
      ] as never);
      setSaving(false);
      if (error) return toast.error(error.message);
      toast.success("Boiling entry added");
      onSaved();
      onOpenChange(false);
      return;
    }

    // Dying
    const valid = lines.filter(
      (l) =>
        l.process.trim() !== "" ||
        l.colour.trim() !== "" ||
        (Number(l.qty) || 0) > 0 ||
        (Number(l.rate) || 0) > 0,
    );
    if (valid.length === 0) {
      toast.error("Add at least one line item");
      return;
    }
    for (const l of valid) {
      if (!l.process) return toast.error("Each row needs a Process");
      if (!l.colour.trim()) return toast.error("Each row needs a Colour");
      if (!((Number(l.qty) || 0) > 0))
        return toast.error("Each row needs a Quantity greater than 0");
    }

    // Dying duplicate detection — match each new line against existing
    // In-House dying rows on the same date+process+colour+qty.
    const dyingExisting = existing.filter(
      (r) =>
        r.values.out_type === "In-House" && r.values.main_category !== "Boiling",
    );
    const dupes: string[] = [];
    for (const l of valid) {
      const qty = Number(l.qty) || 0;
      const dup = findDuplicateCandidate(dyingExisting, {
        date: dateStr,
        colour: l.colour,
        qty,
        process: l.process,
      });
      if (dup) dupes.push(`${l.process} · ${l.colour} · ${qty} K`);
    }
    if (dupes.length > 0) {
      const ok = window.confirm(
        `Identical Dying ${
          dupes.length === 1 ? "entry already exists" : "entries already exist"
        } for ${dateStr}:\n\n${dupes.join("\n")}\n\nSave anyway?`,
      );
      if (!ok) return;
    }


    setSaving(true);
    const baseSort = await getNextSortBase();
    const payload = valid.map((l, i) => {
      const qty = Number(l.qty) || 0;
      const rate = Number(l.rate) || 0;
      const lineStatus: StatusOption = l.status;
      const lineProcess = l.process;
      return {
        table_id: tableId,
        sort_order: baseSort + i,
        values: {
          date: dateStr,
          out_type: "In-House",
          main_category: "Dyeing",
          process: lineProcess,
          colour: l.colour,
          qty,
          rate,
          line_total: qty * rate,
          status: lineStatus,
          person: l.person,
          remarks: l.remarks,
          ...(lineStatus === "Finished"
            ? { finished: qty, finished_at: new Date().toISOString() }
            : {}),
        } as Record<string, unknown>,
      };
    });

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
      : subProcess === "boiling"
        ? "Submit Boiling"
        : `Submit (${lines.filter((l) => (Number(l.qty) || 0) > 0).length || lines.length} ${
            lines.length === 1 ? "row" : "rows"
          })`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl font-[Poppins] sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="font-[Poppins] text-lg font-semibold">
            {isEdit ? "Edit In-House Entry" : "Add In-House Entry"} — {tableName}
          </DialogTitle>
          <DialogDescription className="font-[Poppins]">
            {isEdit
              ? "Update this row's values. Switch sub-process if needed."
              : "Boiling happens first, then Dying. Pick the sub-process below."}
          </DialogDescription>
        </DialogHeader>


        {/* Sub-process toggle */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5">
            {(["boiling", "dying"] as const).map((opt) => {
              const active = subProcess === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => switchTab(opt)}
                  className={cn(
                    "rounded-full px-5 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-background/60",
                  )}
                >
                  {opt === "boiling" ? "Boiling" : "Dying"}
                </button>
              );
            })}
          </div>
        </div>

        {subProcess === "boiling" ? (
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <div className="grid gap-3 md:grid-cols-[180px_1fr_1fr_auto] md:items-end">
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
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Quantity (Kettu)
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={boilQty}
                  onChange={(e) => setBoilQty(e.target.value)}
                  placeholder="0"
                  className="h-9 text-right tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium text-muted-foreground">
                  Rate / Kettu
                </Label>
                <Input
                  type="number"
                  inputMode="decimal"
                  value={boilRate}
                  onChange={(e) => setBoilRate(e.target.value)}
                  placeholder="0"
                  className="h-9 text-right tabular-nums"
                />
              </div>
              <div className="rounded-md border border-border bg-card px-4 py-2 text-right">
                <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Total Amount
                </div>
                <div className="text-2xl font-semibold tabular-nums text-primary">
                  ₹{inr(boilTotal)}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Dying Header */}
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

            {/* Dying Grid */}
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
                      {/* Line 1: Colour | Process | Status | Qty */}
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
                            placeholder="—"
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
                            onValueChange={(v) => updateLine(l.id, { status: v as StatusOption })}
                          >
                            <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {STATUS_OPTIONS.map((s) => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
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
                            <ManageListButton listId={OPTION_LISTS.remarksDye} title="Dyeing Remarks" className="h-5 w-5" />
                          </div>
                          <Select
                            value={l.remarks ? l.remarks : REMARKS_NONE}
                            onValueChange={(v) =>
                              updateLine(l.id, { remarks: v === REMARKS_NONE ? "" : v })
                            }
                          >
                            <SelectTrigger className="h-9"><SelectValue placeholder="—" /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value={REMARKS_NONE} className="text-muted-foreground">—</SelectItem>
                              {remarksOpts.map((s: string) => (
                                <SelectItem key={s} value={s}>{s}</SelectItem>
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
          </>
        )}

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
