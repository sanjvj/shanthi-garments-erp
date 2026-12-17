import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, Plus, Settings2, Trash2 } from "lucide-react";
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
import { OPTION_LISTS } from "@/lib/option-lists";
import { cn } from "@/lib/utils";
import {
  ManageDyeingUnitsDialog,
  type DyeingUnit,
} from "@/components/dying/ManageDyeingUnitsDialog";

type OutwardLine = {
  id: string;
  colour: string;
  qty: string;
  status: string;
  person: string;
  remarks: string;
};
type InwardLine = {
  id: string;
  colour: string;
  qty: string;
  rate: string;
  status: string;
  person: string;
  remarks: string;
};

type Tab = "outward" | "inward";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tableName: string;
  tableId: string;
  colourOptions: string[];
  personOptions: string[];
  onSaved: () => void;
  mode?: "add" | "edit";
  editingRow?: { id: string; values: Record<string, unknown> } | null;
};

const STATUS_OPTS = ["Work in Progress", "Finished"] as const;
const REMARKS_OPTS = ["Match", "Unmatch"] as const;
const REMARKS_NONE = "__none__";

const newOutward = (): OutwardLine => ({
  id: crypto.randomUUID(),
  colour: "",
  qty: "",
  status: "Work in Progress",
  person: "",
  remarks: "",
});

const newInward = (): InwardLine => ({
  id: crypto.randomUUID(),
  colour: "",
  qty: "",
  rate: "",
  status: "Work in Progress",
  person: "",
  remarks: "",
});

const inr = (n: number) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function OutsourceBulkDialog({
  open,
  onOpenChange,
  tableName,
  tableId,
  colourOptions,
  personOptions,
  onSaved,
  mode = "add",
  editingRow = null,
}: Props) {
  const isEdit = mode === "edit" && !!editingRow;
  const [tab, setTab] = useState<Tab>("outward");
  const [date, setDate] = useState<Date>(new Date());

  // Outward state
  const [ycNo, setYcNo] = useState("");
  const [outDyeingUnit, setOutDyeingUnit] = useState("");
  const [totalQty, setTotalQty] = useState("");
  const [outLines, setOutLines] = useState<OutwardLine[]>([newOutward()]);

  // Inward state
  const [grNo, setGrNo] = useState("");
  const [inDyeingUnit, setInDyeingUnit] = useState("");
  const [inLines, setInLines] = useState<InwardLine[]>([newInward()]);
  const [matchedOutwardId, setMatchedOutwardId] = useState<string>("");
  const [outwardChallans, setOutwardChallans] = useState<
    Array<{
      id: string;
      date: string;
      ycNo: string;
      unit: string;
      colours: Array<{ id: string; colour: string; qty: number }>;
    }>
  >([]);

  const [saving, setSaving] = useState(false);

  // Dyeing units (vendor master)
  const [units, setUnits] = useState<DyeingUnit[]>([]);
  const [manageOpen, setManageOpen] = useState(false);
  const dyeingUnitOptions = useMemo(() => units.map((u) => u.name), [units]);

  const fetchUnits = useCallback(async () => {
    const { data, error } = await supabase
      .from("dyeing_units")
      .select("id,name")
      .order("name", { ascending: true });
    if (error) {
      toast.error(error.message);
      return;
    }
    setUnits((data ?? []) as DyeingUnit[]);
  }, []);

  useEffect(() => {
    if (!open) return;
    fetchUnits();
    if (isEdit && editingRow) {
      const v = editingRow.values as Record<string, unknown>;
      const dateStr = String(v.date ?? "").slice(0, 10);
      const [y, m, d] = dateStr.split("-").map(Number);
      setDate(y && m && d ? new Date(y, m - 1, d) : new Date());
      const rt = String(v.record_type ?? "").toLowerCase();
      const isInward =
        rt === "inward" || v.gr_no != null || v.base_amount != null;
      setMatchedOutwardId("");
      setSaving(false);
      if (isInward) {
        setTab("inward");
        setYcNo("");
        setOutDyeingUnit("");
        setTotalQty("");
        setOutLines([newOutward()]);
        setGrNo(String(v.gr_no ?? ""));
        setInDyeingUnit(String(v.dyeing_unit ?? v.outsource_name ?? ""));
        setInLines([
          {
            id: editingRow.id,
            colour: String(v.colour ?? ""),
            qty: v.qty != null ? String(v.qty) : "",
            rate: v.rate != null ? String(v.rate) : "",
            status: String(v.status ?? "Work in Progress"),
            person: String(v.person ?? ""),
            remarks: String(v.remarks ?? ""),
          },
        ]);
      } else {
        setTab("outward");
        setGrNo("");
        setInDyeingUnit("");
        setInLines([newInward()]);
        setYcNo(String(v.yc_no ?? ""));
        setOutDyeingUnit(String(v.dyeing_unit ?? v.outsource_name ?? ""));
        setTotalQty(v.total_qty != null ? String(v.total_qty) : "");
        setOutLines([
          {
            id: editingRow.id,
            colour: String(v.colour ?? ""),
            qty: v.qty != null ? String(v.qty) : "",
            status: String(v.status ?? "Work in Progress"),
            person: String(v.person ?? ""),
            remarks: String(v.remarks ?? ""),
          },
        ]);
      }
      return;
    }
    setTab("outward");
    setDate(new Date());
    setYcNo("");
    setOutDyeingUnit("");
    setTotalQty("");
    setOutLines([newOutward()]);
    setGrNo("");
    setInDyeingUnit("");
    setInLines([newInward()]);
    setMatchedOutwardId("");
    setSaving(false);
  }, [open, fetchUnits, isEdit, editingRow]);


  // Fetch recent unmatched Outward challans for the Inward "Match" dropdown.
  useEffect(() => {
    if (!open || tab !== "inward") return;
    let cancelled = false;
    (async () => {
      const since = new Date();
      since.setDate(since.getDate() - 60);
      const sinceStr = since.toISOString().slice(0, 10);

      // Pull recent outward rows + already-linked inward rows in parallel.
      const [{ data: outRowsRaw }, { data: inRowsRaw }] = await Promise.all([
        supabase
          .from("data_rows")
          .select("id,values,sort_order")
          .eq("table_id", tableId)
          .order("sort_order", { ascending: false })
          .limit(500),
        supabase
          .from("data_rows")
          .select("values")
          .eq("table_id", tableId)
          .limit(2000),
      ]);
      if (cancelled) return;

      const linkedOutwardIds = new Set<string>();
      for (const r of inRowsRaw ?? []) {
        const v = (r.values ?? {}) as Record<string, unknown>;
        if (
          v.record_type === "Inward" &&
          typeof v.source_row_id === "string" &&
          v.source_row_id
        ) {
          linkedOutwardIds.add(v.source_row_id);
        }
      }

      // Group outward lines by yc_no+date+unit (one challan = many colour lines).
      const byChallan = new Map<
        string,
        {
          id: string;
          date: string;
          ycNo: string;
          unit: string;
          colours: Array<{ id: string; colour: string; qty: number }>;
        }
      >();
      for (const r of outRowsRaw ?? []) {
        const v = (r.values ?? {}) as Record<string, unknown>;
        if (v.out_type !== "Out-Source") continue;
        if (v.record_type !== "Outward") continue;
        const d = String(v.date ?? "").slice(0, 10);
        if (!d || d < sinceStr) continue;
        const yc = String(v.yc_no ?? "").trim();
        const unit = String(v.dyeing_unit ?? "").trim();
        const key = `${yc}|${d}|${unit}`;
        const id = r.id as string;
        const existing = byChallan.get(key) ?? {
          id, // use first line's id as challan reference id
          date: d,
          ycNo: yc,
          unit,
          colours: [],
        };
        existing.colours.push({
          id,
          colour: String(v.colour ?? ""),
          qty: Number(v.qty) || 0,
        });
        byChallan.set(key, existing);
      }

      // Drop fully-matched challans (every line already referenced).
      const remaining = Array.from(byChallan.values()).filter((ch) =>
        ch.colours.some((c) => !linkedOutwardIds.has(c.id)),
      );
      setOutwardChallans(remaining);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, tab, tableId]);


  // Clear a selected unit if it no longer exists after a rename/delete
  useEffect(() => {
    const names = new Set(units.map((u) => u.name));
    if (outDyeingUnit && !names.has(outDyeingUnit)) setOutDyeingUnit("");
    if (inDyeingUnit && !names.has(inDyeingUnit)) setInDyeingUnit("");
  }, [units, outDyeingUnit, inDyeingUnit]);

  const switchTab = (next: Tab) => {
    if (next === tab) return;
    if (next === "outward") {
      setGrNo("");
      setInDyeingUnit("");
      setInLines([newInward()]);
      setMatchedOutwardId("");
    } else {
      setYcNo("");
      setOutDyeingUnit("");
      setTotalQty("");
      setOutLines([newOutward()]);
    }
    setTab(next);
  };

  // When user picks an Outward challan to match, pre-fill the inward lines
  // with the same colour/qty and lock the dyeing unit + date.
  const applyMatchedOutward = (challanId: string) => {
    setMatchedOutwardId(challanId);
    if (!challanId) return;
    const ch = outwardChallans.find((c) => c.id === challanId);
    if (!ch) return;
    setInDyeingUnit(ch.unit);
    try {
      const [y, m, d] = ch.date.split("-").map(Number);
      if (y && m && d) setDate(new Date(y, m - 1, d));
    } catch {
      /* ignore */
    }
    setInLines(
      ch.colours.map((c) => ({
        id: c.id, // reuse outward row id so source_row_id is correct per-line
        colour: c.colour,
        qty: String(c.qty),
        rate: "",
        status: "Work in Progress",
        person: "",
        remarks: "",
      })),
    );
  };


  const outwardSum = useMemo(
    () => outLines.reduce((s, l) => s + (Number(l.qty) || 0), 0),
    [outLines],
  );

  const inwardTotals = useMemo(() => {
    let base = 0;
    let gst = 0;
    let total = 0;
    for (const l of inLines) {
      const b = (Number(l.qty) || 0) * (Number(l.rate) || 0);
      const g = b * 0.05;
      base += b;
      gst += g;
      total += b + g;
    }
    return { base, gst, total };
  }, [inLines]);

  const updateOut = (id: string, patch: Partial<OutwardLine>) =>
    setOutLines((p) => p.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const addOut = () => setOutLines((p) => [...p, newOutward()]);
  const removeOut = (id: string) =>
    setOutLines((p) => (p.length <= 1 ? p : p.filter((l) => l.id !== id)));

  const updateIn = (id: string, patch: Partial<InwardLine>) =>
    setInLines((p) => p.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const addIn = () => setInLines((p) => [...p, newInward()]);
  const removeIn = (id: string) =>
    setInLines((p) => (p.length <= 1 ? p : p.filter((l) => l.id !== id)));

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
    if (!date) return toast.error("Date is required");
    const dateStr = format(date, "yyyy-MM-dd");

    // ---- EDIT MODE ----
    if (isEdit && editingRow) {
      const baseValues = editingRow.values as Record<string, unknown>;
      let nextValues: Record<string, unknown>;
      if (tab === "outward") {
        if (!outDyeingUnit.trim())
          return toast.error("Dyeing Unit is required");
        const l = outLines[0];
        if (!l) return;
        if (!l.colour.trim()) return toast.error("Colour is required");
        const qty = Number(l.qty) || 0;
        if (!(qty > 0)) return toast.error("Quantity must be greater than 0");
        const totalQ = Number(totalQty) || 0;
        nextValues = {
          ...baseValues,
          date: dateStr,
          out_type: "Out-Source",
          record_type: "Outward",
          yc_no: ycNo,
          dyeing_unit: outDyeingUnit,
          outsource_name: outDyeingUnit,
          total_qty: totalQ || qty,
          colour: l.colour,
          qty,
          status: l.status,
          person: l.person,
          remarks: l.remarks,
        };
      } else {
        if (!inDyeingUnit.trim())
          return toast.error("Dyeing Unit is required");
        const l = inLines[0];
        if (!l) return;
        if (!l.colour.trim()) return toast.error("Colour is required");
        const qty = Number(l.qty) || 0;
        const rate = Number(l.rate) || 0;
        if (!(qty > 0)) return toast.error("Quantity must be greater than 0");
        if (rate < 0) return toast.error("Rate cannot be negative");
        const base = qty * rate;
        const gst = base * 0.05;
        const total = base + gst;
        nextValues = {
          ...baseValues,
          date: dateStr,
          out_type: "Out-Source",
          record_type: "Inward",
          gr_no: grNo,
          dyeing_unit: inDyeingUnit,
          colour: l.colour,
          qty,
          rate,
          base_amount: base,
          gst_5: gst,
          line_total: total,
          outsource_name: inDyeingUnit,
          outsource_amount: total,
          status: l.status,
          person: l.person,
          remarks: l.remarks,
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


    if (tab === "outward") {
      if (!outDyeingUnit.trim()) return toast.error("Dyeing Unit is required");
      const valid = outLines.filter(
        (l) => l.colour.trim() !== "" || (Number(l.qty) || 0) > 0,
      );
      if (valid.length === 0) return toast.error("Add at least one colour line");
      for (const l of valid) {
        if (!l.colour.trim()) return toast.error("Each row needs a Colour");
        if (!((Number(l.qty) || 0) > 0))
          return toast.error("Each row needs a Quantity greater than 0");
      }
      const totalQ = Number(totalQty) || 0;
      if (totalQ > 0 && Math.abs(totalQ - outwardSum) > 0.001) {
        const proceed = window.confirm(
          `Line total (${inr(outwardSum)}) does not match Total Quantity (${inr(totalQ)}). Save anyway?`,
        );
        if (!proceed) return;
      }

      setSaving(true);
      const baseSort = await getNextSortBase();
      const payload = valid.map((l, i) => ({
        table_id: tableId,
        sort_order: baseSort + i,
        values: {
          date: dateStr,
          out_type: "Out-Source",
          record_type: "Outward",
          yc_no: ycNo,
          dyeing_unit: outDyeingUnit,
          outsource_name: outDyeingUnit,
          total_qty: totalQ || outwardSum,
          colour: l.colour,
          qty: Number(l.qty) || 0,
          status: l.status,
          person: l.person,
          remarks: l.remarks,
        } as Record<string, unknown>,
      }));
      const { error } = await supabase.from("data_rows").insert(payload as never);
      setSaving(false);
      if (error) return toast.error(error.message);
      toast.success(
        `Saved ${payload.length} outward ${payload.length === 1 ? "line" : "lines"}`,
      );
      onSaved();
      onOpenChange(false);
      return;
    }

    // Inward
    if (!inDyeingUnit.trim()) return toast.error("Dyeing Unit is required");
    const valid = inLines.filter(
      (l) =>
        l.colour.trim() !== "" ||
        (Number(l.qty) || 0) > 0 ||
        (Number(l.rate) || 0) > 0,
    );
    if (valid.length === 0) return toast.error("Add at least one billing line");
    for (const l of valid) {
      if (!l.colour.trim()) return toast.error("Each row needs a Colour");
      if (!((Number(l.qty) || 0) > 0))
        return toast.error("Each row needs a Quantity greater than 0");
      if ((Number(l.rate) || 0) < 0)
        return toast.error("Rate cannot be negative");
    }

    setSaving(true);
    const baseSort = await getNextSortBase();
    const matchedChallan = matchedOutwardId
      ? outwardChallans.find((c) => c.id === matchedOutwardId)
      : undefined;
    const colourToOutwardId = new Map<string, string>();
    if (matchedChallan) {
      for (const c of matchedChallan.colours) {
        colourToOutwardId.set(c.colour.trim().toLowerCase(), c.id);
      }
    }
    const payload = valid.map((l, i) => {
      const qty = Number(l.qty) || 0;
      const rate = Number(l.rate) || 0;
      const base = qty * rate;
      const gst = base * 0.05;
      const total = base + gst;
      // Prefer the row's reused id (set by applyMatchedOutward) — fall back to
      // colour lookup against the matched challan.
      const linkedOutwardId = matchedChallan
        ? matchedChallan.colours.some((c) => c.id === l.id)
          ? l.id
          : colourToOutwardId.get(l.colour.trim().toLowerCase()) ?? ""
        : "";
      const linkFields = linkedOutwardId
        ? {
            source_module: "dye",
            source_row_id: linkedOutwardId,
            matched_yc_no: matchedChallan?.ycNo ?? "",
          }
        : { unmatched: true };
      return {
        table_id: tableId,
        sort_order: baseSort + i,
        values: {
          date: dateStr,
          out_type: "Out-Source",
          record_type: "Inward",
          gr_no: grNo,
          dyeing_unit: inDyeingUnit,
          colour: l.colour,
          qty,
          rate,
          base_amount: base,
          gst_5: gst,
          line_total: total,
          outsource_name: inDyeingUnit,
          outsource_amount: total,
          ...linkFields,
        } as Record<string, unknown>,
      };
    });
    const { error } = await supabase.from("data_rows").insert(payload as never);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(
      `Saved ${payload.length} inward ${payload.length === 1 ? "line" : "lines"}`,
    );
    onSaved();
    onOpenChange(false);
  };

  const sumMatches =
    (Number(totalQty) || 0) === 0 ||
    Math.abs((Number(totalQty) || 0) - outwardSum) < 0.001;

  const submitLabel = saving
    ? "Saving…"
    : isEdit
      ? "Save Changes"
      : tab === "outward"
        ? `Submit Outward (${outLines.filter((l) => (Number(l.qty) || 0) > 0).length || outLines.length})`
        : `Submit Inward (${inLines.filter((l) => (Number(l.qty) || 0) > 0).length || inLines.length})`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl font-[Poppins] sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-[Poppins] text-lg font-semibold">
            {isEdit ? "Edit Out-Source Entry" : "Add Out-Source Entry"} — {tableName}
          </DialogTitle>
          <DialogDescription className="font-[Poppins]">
            {isEdit
              ? "Update this row's values. Switch between Outward and Inward if needed."
              : "Record an Outward delivery challan or an Inward receipt & bill."}
          </DialogDescription>
        </DialogHeader>


        <div className="flex justify-center">
          <div className="inline-flex items-center gap-0.5 rounded-full bg-muted p-0.5">
            {(["outward", "inward"] as const).map((opt) => {
              const active = tab === opt;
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
                  {opt === "outward" ? "Outward (Delivery)" : "Inward (Receipt)"}
                </button>
              );
            })}
          </div>
        </div>

        {tab === "outward" ? (
          <>
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="grid gap-3 md:grid-cols-4 md:items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Delivery Date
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
                    Y.C. No
                  </Label>
                  <Input
                    value={ycNo}
                    onChange={(e) => setYcNo(e.target.value)}
                    placeholder="e.g. YC-123"
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Dyeing Unit
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1">
                      <SearchableSelect
                        value={outDyeingUnit}
                        onChange={setOutDyeingUnit}
                        options={dyeingUnitOptions}
                        placeholder="Select unit"
                        searchPlaceholder="Search units…"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setManageOpen(true)}
                      className="h-9 w-9 shrink-0"
                      aria-label="Manage dyeing units"
                      title="Manage Dyeing Units"
                    >
                      <Settings2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Total Quantity
                  </Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={totalQty}
                    onChange={(e) => setTotalQty(e.target.value)}
                    placeholder="0"
                    className="h-9 text-right tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="hidden grid-cols-[1fr_140px_36px] gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground md:grid">
                <div>Colour</div>
                <div className="text-right">Quantity</div>
                <div />
              </div>

              {outLines.map((l) => {
                const canRemove = outLines.length > 1;
                return (
                  <div
                    key={l.id}
                    className="rounded-md border border-border bg-card p-2 md:grid md:grid-cols-[1fr_140px_36px] md:items-center md:gap-2 md:border-transparent md:bg-transparent md:p-0"
                  >
                    <div className="md:contents">
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Colour
                        </Label>
                        <SearchableSelect
                          value={l.colour}
                          onChange={(v) => updateOut(l.id, { colour: v })}
                          options={colourOptions}
                          placeholder="Colour"
                          listId={OPTION_LISTS.colours}
                          listTitle="Colours"
                        />
                      </div>
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Quantity
                        </Label>
                        <Input
                          type="number"
                          inputMode="decimal"
                          value={l.qty}
                          onChange={(e) => updateOut(l.id, { qty: e.target.value })}
                          placeholder="0"
                          className="h-9 text-right tabular-nums"
                        />
                      </div>
                      {!isEdit && (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={!canRemove}
                            onClick={() => removeOut(l.id)}
                            className="h-9 w-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            aria-label="Remove row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {!isEdit && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={addOut}
                  className="w-full border-dashed font-[Poppins]"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add Colour
                </Button>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <span
                  className={cn(
                    "rounded-full px-3 py-1 text-[11px] font-semibold tabular-nums",
                    sumMatches
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
                  )}
                >
                  Σ lines: {inr(outwardSum)}
                  {(Number(totalQty) || 0) > 0 &&
                    ` / Total: ${inr(Number(totalQty) || 0)}`}
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Match upstream Outward challan — prevents typing the same bill twice */}
            {!isEdit && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
              <Label className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Match Outward Challan
              </Label>
              <div className="mt-1.5 grid gap-2 md:grid-cols-[1fr_auto] md:items-center">
                <SearchableSelect
                  value={
                    matchedOutwardId
                      ? (() => {
                          const ch = outwardChallans.find(
                            (c) => c.id === matchedOutwardId,
                          );
                          return ch
                            ? `${ch.ycNo || "(no YC)"} · ${ch.date} · ${ch.unit}`
                            : "";
                        })()
                      : ""
                  }
                  onChange={(label) => {
                    const ch = outwardChallans.find(
                      (c) =>
                        `${c.ycNo || "(no YC)"} · ${c.date} · ${c.unit}` ===
                        label,
                    );
                    applyMatchedOutward(ch?.id ?? "");
                  }}
                  options={outwardChallans.map(
                    (c) => `${c.ycNo || "(no YC)"} · ${c.date} · ${c.unit}`,
                  )}
                  placeholder={
                    outwardChallans.length === 0
                      ? "No unmatched outward challans"
                      : "Pick the outward this inward is billing for…"
                  }
                  searchPlaceholder="Search YC / date / unit…"
                />
                {matchedOutwardId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setMatchedOutwardId("");
                      setInLines([newInward()]);
                    }}
                    className="text-xs"
                  >
                    Clear match
                  </Button>
                )}
              </div>
              <p className="mt-1.5 text-[10px] italic text-muted-foreground">
                Linking prevents the same bill from being entered twice and
                auto-fills colour & qty.
              </p>
            </div>
            )}


            <div className="rounded-lg border border-border bg-muted/40 p-3">

              <div className="grid gap-3 md:grid-cols-3 md:items-end">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Date Inward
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
                    G.R. No / Bill No.
                  </Label>
                  <Input
                    value={grNo}
                    onChange={(e) => setGrNo(e.target.value)}
                    placeholder="e.g. GR-456"
                    className="h-9"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-muted-foreground">
                    Dyeing Unit
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1">
                      <SearchableSelect
                        value={inDyeingUnit}
                        onChange={setInDyeingUnit}
                        options={dyeingUnitOptions}
                        placeholder="Select unit"
                        searchPlaceholder="Search units…"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => setManageOpen(true)}
                      className="h-9 w-9 shrink-0"
                      aria-label="Manage dyeing units"
                      title="Manage Dyeing Units"
                    >
                      <Settings2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="hidden grid-cols-[1fr_90px_110px_110px_90px_110px_36px] gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground md:grid">
                <div>Colour</div>
                <div className="text-right">Qty</div>
                <div className="text-right">Rate / Kattu</div>
                <div className="text-right">Base</div>
                <div className="text-right">5%</div>
                <div className="text-right">Total</div>
                <div />
              </div>

              {inLines.map((l) => {
                const qty = Number(l.qty) || 0;
                const rate = Number(l.rate) || 0;
                const base = qty * rate;
                const gst = base * 0.05;
                const total = base + gst;
                const canRemove = inLines.length > 1;
                return (
                  <div
                    key={l.id}
                    className="rounded-md border border-border bg-card p-2 md:grid md:grid-cols-[1fr_90px_110px_110px_90px_110px_36px] md:items-center md:gap-2 md:border-transparent md:bg-transparent md:p-0"
                  >
                    <div className="md:contents">
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Colour
                        </Label>
                        <SearchableSelect
                          value={l.colour}
                          onChange={(v) => updateIn(l.id, { colour: v })}
                          options={colourOptions}
                          placeholder="Colour"
                          listId={OPTION_LISTS.colours}
                          listTitle="Colours"
                        />
                      </div>
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Qty
                        </Label>
                        <Input
                          type="number"
                          inputMode="decimal"
                          value={l.qty}
                          onChange={(e) => updateIn(l.id, { qty: e.target.value })}
                          placeholder="0"
                          className="h-9 text-right tabular-nums"
                        />
                      </div>
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Rate / Kattu
                        </Label>
                        <Input
                          type="number"
                          inputMode="decimal"
                          value={l.rate}
                          onChange={(e) => updateIn(l.id, { rate: e.target.value })}
                          placeholder="0"
                          className="h-9 text-right tabular-nums"
                        />
                      </div>
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Base
                        </Label>
                        <div className="flex h-9 items-center justify-end rounded-md border border-border bg-muted/40 px-3 text-sm font-medium tabular-nums text-foreground">
                          ₹{inr(base)}
                        </div>
                      </div>
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          5%
                        </Label>
                        <div className="flex h-9 items-center justify-end rounded-md border border-border bg-muted/40 px-3 text-sm font-medium tabular-nums text-foreground">
                          ₹{inr(gst)}
                        </div>
                      </div>
                      <div className="mb-1 md:mb-0">
                        <Label className="mb-1 block text-[10px] font-medium uppercase text-muted-foreground md:hidden">
                          Total
                        </Label>
                        <div className="flex h-9 items-center justify-end rounded-md border border-primary/30 bg-primary/10 px-3 text-sm font-semibold tabular-nums text-primary">
                          ₹{inr(total)}
                        </div>
                      </div>
                      {!isEdit && (
                        <div className="flex justify-end">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={!canRemove}
                            onClick={() => removeIn(l.id)}
                            className="h-9 w-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            aria-label="Remove row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {!isEdit && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={addIn}
                  className="w-full border-dashed font-[Poppins]"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add Row
                </Button>
              )}

              <div className="mt-2 grid gap-2 rounded-lg border border-border bg-muted/40 p-3 md:grid-cols-3">
                <div className="text-right">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Σ Base
                  </div>
                  <div className="text-lg font-semibold tabular-nums">
                    ₹{inr(inwardTotals.base)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Σ 5%
                  </div>
                  <div className="text-lg font-semibold tabular-nums">
                    ₹{inr(inwardTotals.gst)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Σ Total
                  </div>
                  <div className="text-2xl font-semibold tabular-nums text-primary">
                    ₹{inr(inwardTotals.total)}
                  </div>
                </div>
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
      <ManageDyeingUnitsDialog
        open={manageOpen}
        onOpenChange={setManageOpen}
        units={units}
        onChanged={fetchUnits}
      />
    </Dialog>
  );
}
