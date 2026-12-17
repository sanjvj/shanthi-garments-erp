import React, { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X, Check, Pencil, Trash2, Settings2, LayoutGrid } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { toast } from "sonner";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ColourAllocationEditor, sumAllocKali, type ColourAlloc } from "@/components/production/ColourAllocationEditor";
import { PakkalDetailsEditor, sumPakkalMeter, sumPakkalSubtotal, type PakkalDetail } from "@/components/production/PakkalDetailsEditor";
import { findPerPageMeter, findHoldBalance, findPerPageDetails, findHoldBalanceByYarn } from "@/lib/pakkal-calc";
import { WpDeliveryEditor, sumDeliverySarees, type DeliverySet } from "@/components/wp/WpDeliveryEditor";
import { OrdItemsEditor, sumOrdItemsAmount, type OrdItem } from "@/components/orders/OrdItemsEditor";
import { DispItemsEditor, sumDispItemsQty, sumDispItemsAmount, uniqueJoin, type DispItem } from "@/components/disp/DispItemsEditor";
import { WpDeductionsEditor, sumDeductions, type Deduction } from "@/components/wp/WpDeductionsEditor";
import { buildJobsFromRows, jobKey, computeJobDue } from "@/lib/weaver-pay-jobs";
import { ColumnLayoutEditor } from "@/components/column-layout-editor";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import type { Row } from "@/lib/formula";


const PAKKAL_NAMES_LIST_ID = "c1111111-0000-4000-8000-000000000002";
const PAKKAL_SUPPLIERS_LIST_ID = "c1111111-0000-4000-8000-000000000004";
// Pakkal field ordering now comes from columns.sort_order in the DB (admin-editable).

const PAKKAL_WEAVER_ONLY = new Set(["design", "pt_no", "color", "bellu_type", "delivery_bill_no"]);
// pakkal_amount is shown via the computed Net Payment panel (not as a raw input)
// but still kept in PAKKAL_SUPPLIER_ONLY so it's filtered out of Weaver view.
const PAKKAL_SUPPLIER_ONLY = new Set(["pakkal_amount", "remarks", "gst_percent"]);
// Derived display fields for Pakkal-Weaver — rendered in a dedicated computed panel.
// Derived/auto-computed fields hidden from the Weaver form grid — they show
// up in the dedicated Pakkal Calculation panel above the grid instead.
// (pakkal_sets is NOT derived — it is the input the user fills in.)
const PAKKAL_DERIVED = new Set([
  "per_page_meter", "pakkal_given", "pages_full", "last_page_meter",
  "pt_end_page", "excess_meter", "hold_after",
  // legacy single-number field replaced by pakkal_sets editor
  "pakkal_meter", "ends_count",
]);
const PAKKAL_HIDDEN_ALWAYS = new Set(["in_qty", "out_qty", "stock", "entry_type"]);
// In Supplier mode, the raw pakkal_amount input is hidden — we show a derived
// "Net Payment" summary panel and write the computed value into pakkal_amount on save.
const PAKKAL_SUPPLIER_HIDDEN_FIELDS = new Set(["pakkal_amount"]);

export type FormColumn = {
  id: string;
  key: string;
  label: string;
  data_type: string;
  unit: string | null;
  formula: string | null;
  options_list_id: string | null;
  role_badge: string | null;
  hidden?: boolean;
  form_col_span?: number | null;
};

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  mode: "add" | "edit";
  tableName: string;
  tableId?: string;
  moduleSlug?: string;

  columns: FormColumn[];
  initial: Row;
  optsByList: Record<string, string[]>;
  pfRows?: Row[];
  wpRows?: Row[];
  invRows?: Row[];
  pakkalRows?: Row[];
  ordRows?: Row[];
  extraBillOptions?: string[];
  onSubmit: (values: Row) => Promise<void> | void;
  saving?: boolean;

  /** When true, render only the form fields (no Dialog shell, no header, no footer).
   * Used by batch-entry parent dialogs (e.g. ProductionFlowBatchDialog). */
  embedded?: boolean;
  /** When true, omit the `date` column from the rendered field grid. The parent
   * supplies a global date that is stamped onto each row on submit. */
  hideDateField?: boolean;
  /** Fires whenever `values` changes — lets the batch parent collect each row's state. */
  onValuesChange?: (values: Row) => void;
  /** When set, lock the Pakkal Weaver/Supplier toggle to this kind and hide it. */
  lockPakkalKind?: "Weaver" | "Supplier";
  /** When true, hide admin-only affordances (Edit field layout, Manage options).
   * Used by the public Quick Entry page which has no app auth session. */
  publicMode?: boolean;
};

function fmtNow() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function RowFormDialog({
  open, onOpenChange, mode, tableName, tableId, moduleSlug, columns, initial, optsByList, pfRows = [], wpRows = [], invRows = [], pakkalRows = [], ordRows = [], extraBillOptions = [], onSubmit, saving,
  embedded = false, hideDateField = false, onValuesChange, lockPakkalKind, publicMode = false,
}: Props) {
  const [values, setValues] = useState<Row>(initial);
  const { role } = useAuth();
  const isAdmin = !publicMode && role === "admin";
  const [layoutMode, setLayoutMode] = useState(false);
  const qc = useQueryClient();

  const onValuesChangeRef = useRef<Props["onValuesChange"]>(onValuesChange);

  useEffect(() => {
    onValuesChangeRef.current = onValuesChange;
  }, [onValuesChange]);

  // Notify batch parents whenever values change.
  useEffect(() => {
    onValuesChangeRef.current?.(values);
  }, [values]);

  const [managingFor, setManagingFor] = useState<string | null>(null); // column id with open manage panel
  const [newOption, setNewOption] = useState("");
  const [newOptionPhone, setNewOptionPhone] = useState("");
  const [addingSaving, setAddingSaving] = useState(false);
  const [editingOption, setEditingOption] = useState<string | null>(null); // original value being edited
  const [editingValue, setEditingValue] = useState("");
  const [opBusy, setOpBusy] = useState(false);

  const [yarnAction, setYarnAction] = useState<"in" | "out">("in");
  const [dyeAction, setDyeAction] = useState<"in" | "out">("in");
  const [sizeAction, setSizeAction] = useState<"in" | "out">("in");
  const [pakkalKind, setPakkalKind] = useState<"Weaver" | "Supplier">("Weaver");
  const [wpType, setWpType] = useState<"Inward" | "Payment" | "Inward + Payment">("Inward");

  useEffect(() => { if (!open) setLayoutMode(false); }, [open]);

  const initialRef = useRef(initial);
  initialRef.current = initial;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    const init = initialRef.current;
    setValues(init);
    if (moduleSlug === "yarn") {
      const outQ = Number((init as Row)?.out_qty) || 0;
      const inQ = Number((init as Row)?.in_qty) || 0;
      const outType = String((init as Row)?.out_type ?? "").trim();
      const startOut = mode === "edit" && (outQ > 0 || (outType !== "" && inQ <= 0));
      setYarnAction(startOut ? "out" : "in");
    }
    if (moduleSlug === "dye") {
      const outType = String((init as Row)?.out_type ?? "").trim();
      const startOut = outType === "Out-Source";
      setDyeAction(startOut ? "out" : "in");
      if (mode === "add" && !outType) {
        setValues((prev) => ({ ...prev, out_type: "In-House" }));
      }
    }
    if (moduleSlug === "size") {
      const src = String((init as Row)?.source ?? "").trim();
      const startOut = src === "Out-Source";
      setSizeAction(startOut ? "out" : "in");
      if (mode === "add" && !src) {
        setValues((prev) => ({ ...prev, source: "In-House" }));
      }
    }
    if (moduleSlug === "pakkal") {
      const savedKind = String((init as Row)?.entry_type ?? "").trim();
      const kind: "Weaver" | "Supplier" = lockPakkalKind
        ? lockPakkalKind
        : savedKind === "Supplier" ? "Supplier" : "Weaver";
      setPakkalKind(kind);
      if (mode === "add" && (!savedKind || lockPakkalKind)) {
        setValues((prev) => ({ ...prev, entry_type: kind }));
      }
    }
    if (moduleSlug === "wp") {
      const savedType = String((init as Row)?.type ?? "").trim();
      const t: "Inward" | "Payment" | "Inward + Payment" =
        savedType === "Payment" || savedType === "Inward + Payment" ? savedType : "Inward";
      setWpType(t);
      if (mode === "add" && !savedType) {
        setValues((prev) => ({ ...prev, type: "Inward" }));
      }
      // Backfill delivery_sets from legacy sarees_delivered so old rows are editable.
      const existingSets = Array.isArray((init as Row)?.delivery_sets)
        ? ((init as Row).delivery_sets as DeliverySet[])
        : [];
      const legacyDelivered = Number((init as Row)?.sarees_delivered) || 0;
      if (existingSets.length === 0 && legacyDelivered > 0) {
        setValues((prev) => ({
          ...prev,
          delivery_sets: [{ type: "", meter: null, sarees: legacyDelivered }],
        }));
      }
    }
    if (moduleSlug === "pf" && mode === "add") {
      setValues((prev) => ({
        ...prev,
        extra_meters: prev.extra_meters ?? 0,
        extra_rate: prev.extra_rate ?? 80,
        extra_wages: prev.extra_wages ?? 0,
      }));
    }
  }, [open, moduleSlug, mode]);

  const isSize = moduleSlug === "size";
  const isDye = moduleSlug === "dye";
  const isPf = moduleSlug === "pf";
  const isWp = moduleSlug === "wp";
  const isOrd = moduleSlug === "ord";
  const isDisp = moduleSlug === "disp";
  const isYarn = moduleSlug === "yarn";
  const isPakkal = moduleSlug === "pakkal";
  const isPakkalSupplier = isPakkal && pakkalKind === "Supplier";

  // Dispatch: when an Order No is selected, auto-fill buyer & design from the order.
  const dispOrderOptions = useMemo(() => {
    if (!isDisp) return [] as { value: string; label: string; row: Row }[];
    const seen = new Set<string>();
    const list: { value: string; label: string; row: Row }[] = [];
    for (const r of ordRows) {
      const no = String(r?.order_no ?? "").trim();
      if (!no || seen.has(no)) continue;
      seen.add(no);
      const who = String(r?.customer_name ?? "").trim();
      list.push({ value: no, label: who ? `${no} — ${who}` : no, row: r });
    }
    return list.sort((a, b) => a.value.localeCompare(b.value));
  }, [isDisp, ordRows]);

  function applyOrderToDispatch(orderNo: string) {
    const found = dispOrderOptions.find((o) => o.value === orderNo);
    setValues((prev) => {
      const next: Row = { ...prev, order_no: orderNo };
      if (found) {
        const o = found.row;
        if (o.customer_name && !prev.buyer_name) next.buyer_name = o.customer_name;
        if (o.city && !prev.city) next.city = o.city;
        if (o.design && !prev.design) next.design = o.design;

        // Seed disp items: one row per design from the order's items (or a
        // single row from order.design as fallback). User picks colors + qty.
        const existing = Array.isArray(prev.items) ? (prev.items as DispItem[]) : [];
        const hasUserItems = existing.some(
          (r) => String(r?.color ?? "").trim() || (Number(r?.qty) || 0) > 0,
        );
        if (!hasUserItems) {
          const orderItems = Array.isArray(o.items)
            ? (o.items as Array<{ design?: string; qty?: number | null }>)
            : [];
          const seeded: DispItem[] = [];
          if (orderItems.length > 0) {
            for (const it of orderItems) {
              const d = String(it?.design ?? "").trim();
              if (!d) continue;
              seeded.push({ design: d, color: "", qty: null });
            }
          }
          if (seeded.length === 0 && o.design) {
            seeded.push({ design: String(o.design), color: "", qty: null });
          }
          if (seeded.length > 0) next.items = seeded;
        }
      }
      return next;
    });
  }


  // Orders/Dispatch: compute per-(design,color) stock balance from inventory rows.
  // When editing an existing Dispatch row, add back this row's own previous
  // deductions so the editor shows the stock as it was BEFORE this dispatch —
  // letting the user re-allocate without seeing a misleading reduced figure.
  const editingDispId = isDisp && mode === "edit" ? ((initial as { id?: string })?.id ?? null) : null;
  const ordStock = useMemo(() => {
    const m = new Map<string, number>();
    if (!isOrd && !isDisp) return m;
    for (const r of invRows) {
      const d = String(r?.design ?? "").trim();
      const c = String(r?.color_item ?? "").trim();
      if (!d || !c) continue;
      // Skip this dispatch's own inventory rows when editing — we'll undo them virtually.
      if (editingDispId && String((r as Row)?.source_dispatch_id ?? "") === editingDispId) continue;
      const key = `${d}__${c}`;
      const delta = (Number(r?.in_qty) || 0) - (Number(r?.out_qty) || 0);
      m.set(key, (m.get(key) ?? 0) + delta);
    }
    return m;
  }, [isOrd, isDisp, invRows, editingDispId]);

  const ordSelectedDesign = String(values?.design ?? "");
  const ordColoursInStock = useMemo(() => {
    if ((!isOrd && !isDisp) || !ordSelectedDesign) return [] as { color: string; stock: number }[];
    const list: { color: string; stock: number }[] = [];
    for (const [key, stock] of ordStock) {
      const [d, c] = key.split("__");
      if (d === ordSelectedDesign && stock > 0) list.push({ color: c, stock });
    }
    return list.sort((a, b) => a.color.localeCompare(b.color));
  }, [isOrd, isDisp, ordSelectedDesign, ordStock]);

  const ordAvailable = useMemo(() => {
    if (!isOrd && !isDisp) return 0;
    const d = String(values?.design ?? "");
    const c = String(values?.color ?? "");
    if (!d || !c) return 0;
    return ordStock.get(`${d}__${c}`) ?? 0;
  }, [isOrd, isDisp, ordStock, values?.design, values?.color]);

  const ordQtyNum = Number(values?.qty) || 0;
  const ordQtyExceeds = (isOrd || isDisp) && ordQtyNum > ordAvailable;

  // Out-source detection
  const isOutSourced = isSize
    ? values?.["source"] === "Out-Source"
    : values?.["out_type"] === "Out-Source";

  // Which keys are locked when out-sourced
  const outSourceLocked = useMemo<Set<string>>(() => {
    if (isSize) return new Set(["sizing1", "sizing2", "sizing3", "person"]);
    if (isDye) return new Set(["day1", "day2", "day3", "person"]);
    return new Set();
  }, [isSize, isDye]);

  // Keys locked when In-House (out-source-only fields)
  const inHouseLocked = useMemo<Set<string>>(() => {
    if (isDye) return new Set(["outsource_name", "outsource_amount"]);
    if (isSize) return new Set(["outsource_name", "outsource_amount"]);
    return new Set();
  }, [isDye, isSize]);

  // Sequential locks for sizing workflow
  function isSequentiallyLocked(key: string): boolean {
    if (isSize && !isOutSourced) {
      const num = (v: unknown) => {
        const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
        return Number.isFinite(n) ? n : 0;
      };
      if (key === "sizing2") return num(values?.["sizing1"]) <= 0;
      if (key === "sizing3") return num(values?.["sizing2"]) <= 0;
      if (key === "finished") return num(values?.["sizing2"]) <= 0;
    }
    if (isSize && isOutSourced) {
      const num = (v: unknown) => {
        const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
        return Number.isFinite(n) ? n : 0;
      };
      if (key === "finished") return num(values?.["outsource_amount"]) <= 0;
    }
    if (isPf) {
      if (key === "end_date") return !values?.["start_date"];
    }
    return false;
  }




  // ---- Weaver Pay: resolve Bill No + Page No → Production Flow job
  const wpBillOptions = useMemo<string[]>(() => {
    if (!isWp) return [];
    const set = new Set<string>();
    for (const pf of pfRows) {
      const b = String(pf.bill_no ?? "").trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort();
  }, [isWp, pfRows]);

  const wpPageOptions = useMemo<string[]>(() => {
    if (!isWp) return [];
    const bill = String(values?.bill_no ?? "").trim();
    const set = new Set<string>();
    for (const pf of pfRows) {
      if (String(pf.bill_no ?? "").trim() !== bill) continue;
      const p = String(pf.pt_no ?? "").trim();
      if (p) set.add(p);
    }
    return Array.from(set).sort();
  }, [isWp, pfRows, values?.bill_no]);

  const wpJob = useMemo(() => {
    if (!isWp) return null;
    const bill = String(values?.bill_no ?? "").trim();
    const page = String(values?.pt_no ?? "").trim();
    if (!bill || !page) return null;
    const pf = pfRows.find(
      (r) => String(r.bill_no ?? "").trim() === bill && String(r.pt_no ?? "").trim() === page,
    );
    if (!pf) return null;
    const n = (v: unknown) => {
      const x = typeof v === "number" ? v : parseFloat(String(v ?? ""));
      return Number.isFinite(x) ? x : 0;
    };
    const alloc = Array.isArray(pf.colour_alloc) ? (pf.colour_alloc as ColourAlloc[]) : [];
    const colors = alloc
      .map((a) => String(a?.colour ?? "").trim())
      .filter((s) => s.length > 0)
      .join(", ");

    // Build the job using OTHER WP rows (exclude the row being edited),
    // then layer the in-flight draft on top so the panel reflects unsaved edits.
    const editingId = (initial as { id?: string })?.id ?? null;
    const k = jobKey(bill, page);
    const otherWp = wpRows.filter((r) => (r as { id?: string }).id !== editingId);
    const baseJob = buildJobsFromRows(otherWp, [pf]).find((j) => j.key === k);
    if (!baseJob) return null;

    const draftDelivered =
      sumDeliverySarees(values?.delivery_sets as DeliverySet[] | undefined)
      || n(values?.sarees_delivered);
    const draftPaid =
      values?.type === "Payment" || values?.type === "Inward + Payment"
        ? n(values?.amount_paid)
        : 0;
    const draftDeductions = sumDeductions(values?.deductions as Deduction[] | undefined);

    const liveJob = {
      ...baseJob,
      delivered: baseJob.delivered + draftDelivered,
      paid: baseJob.paid + draftPaid,
      deductions: baseJob.deductions + draftDeductions,
    };
    const due = computeJobDue(liveJob);
    const remaining = Math.max(0, liveJob.agreed_sarees - liveJob.delivered);

    return {
      pf,
      weaver: liveJob.weaver,
      design: liveJob.design,
      colors,
      agreed: liveJob.agreed_sarees,
      paavu: liveJob.total_amount,
      extraRate: liveJob.extra_rate,
      extraSarees: due.extraSarees,
      extraAmount: due.extraAmount,
      deductions: due.deductions,
      totalDue: due.due,
      balance: due.balance,
      paid: liveJob.paid,
      date: liveJob.job_date,
      delivered: liveJob.delivered,
      remaining,
    };
  }, [
    isWp, pfRows, wpRows,
    values?.bill_no, values?.pt_no,
    values?.delivery_sets, values?.sarees_delivered,
    values?.amount_paid, values?.deductions, values?.type,
    initial,
  ]);

  // ---- Pakkal: Bill No (Yellow List) options pulled from PF + Sizing + Dying
  const pakkalBillOptions = useMemo<string[]>(() => {
    if (!isPakkal) return [];
    const set = new Set<string>();
    for (const pf of pfRows) {
      const b = String(pf.bill_no ?? "").trim();
      if (b) set.add(b);
    }
    for (const v of extraBillOptions) {
      const s = String(v ?? "").trim();
      if (s) set.add(s);
    }
    return Array.from(set).sort();
  }, [isPakkal, pfRows, extraBillOptions]);

  // ---- Pakkal-Weaver derivation
  // User enters total given (pakkal_meter, e.g. 1000) + starting page (pt_no).
  // Per-page metre is pulled from the matching Production-Flow row (weaver+design).
  // Hold balance comes from prior Pakkal entries for the same (weaver, design).
  const isPakkalWeaver = isPakkal && pakkalKind === "Weaver";
  const editingRowId = mode === "edit" ? ((initial as { id?: string })?.id ?? null) : null;

  const pakkalDerived = useMemo(() => {
    if (!isPakkalWeaver) return null;
    // Given = sum of (count × metre per set) from the Pakkal Sets editor.
    const sets = Array.isArray(values?.pakkal_sets)
      ? (values!.pakkal_sets as PakkalDetail[])
      : [];
    const given = sumPakkalMeter(sets);
    const explicit = Number(values?.per_page_meter) || 0;
    const perPage = explicit > 0
      ? explicit
      : findPerPageMeter(pfRows, {
          weaver: values?.weaver,
          design: values?.design,
          bill_no: values?.bill_no,
        });
    const holdBefore = findHoldBalance(pakkalRows, {
      weaver: values?.weaver,
      design: values?.design,
      excludeRowId: editingRowId,
    });
    const supply = given + holdBefore;
    let pagesFull = 0;
    let lastPage = 0;
    let endPage: number | "" = "";
    if (perPage > 0) {
      pagesFull = Math.floor(supply / perPage);
      lastPage = +(supply - pagesFull * perPage).toFixed(3);
      const startRaw = parseInt(String(values?.pt_no ?? ""), 10);
      if (Number.isFinite(startRaw)) {
        const totalPages = pagesFull + (lastPage > 0 ? 1 : 0);
        endPage = totalPages > 0 ? startRaw + totalPages - 1 : startRaw;
      }
    }
    // Per-yarn breakdown: union of yarn names from PF requirement and given sets
    const pfDetails = findPerPageDetails(pfRows, {
      weaver: values?.weaver,
      design: values?.design,
      bill_no: values?.bill_no,
    });
    const toCount = (c: unknown) => {
      const n = typeof c === "number" ? c : parseFloat(String(c ?? ""));
      return Number.isFinite(n) && n > 0 ? n : 1;
    };
    const toMeter = (m: unknown) => {
      const n = typeof m === "number" ? m : parseFloat(String(m ?? ""));
      return Number.isFinite(n) ? n : 0;
    };
    const yarnMap = new Map<string, { yarn: string; required: number; given: number }>();
    for (const d of pfDetails) {
      const y = String(d?.yarn ?? "").trim();
      if (!y) continue;
      const m = toCount(d?.count) * toMeter(d?.meter);
      const prev = yarnMap.get(y) ?? { yarn: y, required: 0, given: 0 };
      prev.required += m;
      yarnMap.set(y, prev);
    }
    for (const s of sets) {
      const y = String(s?.yarn ?? "").trim();
      if (!y) continue;
      const m = toCount(s?.count) * toMeter(s?.meter);
      const prev = yarnMap.get(y) ?? { yarn: y, required: 0, given: 0 };
      prev.given += m;
      yarnMap.set(y, prev);
    }
    const perYarn = Array.from(yarnMap.values()).map((r) => ({
      yarn: r.yarn,
      required: +r.required.toFixed(3),
      given: +r.given.toFixed(3),
      excess: +(r.given - r.required).toFixed(3),
    }));

    const holdByYarn = findHoldBalanceByYarn(pakkalRows, pfRows, {
      weaver: values?.weaver,
      design: values?.design,
      excludeRowId: editingRowId,
    });

    return {
      perPage,
      given,
      holdBefore,
      supply,
      pagesFull,
      lastPage,
      endPage,
      perYarn,
      holdByYarn,
    };
  }, [isPakkalWeaver, values?.pakkal_sets, values?.per_page_meter, values?.weaver, values?.design, values?.bill_no, values?.pt_no, pfRows, pakkalRows, editingRowId]);


  // ---- Production Flow: live Pakkal Meter allocation breakup
  //   Bill No dropdown sourced from Pakkal module rows.
  //   Total = pakkal_meter of the matching Pakkal row (prefer same weaver, else first).
  //   Allocated = sum of pakkal_meter on existing PF rows with same Bill No, excluding this row.
  const pfPakkalBillOptions = useMemo<string[]>(() => {
    if (!isPf) return [];
    const set = new Set<string>();
    for (const p of pakkalRows) {
      const b = String(p?.bill_no ?? "").trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort();
  }, [isPf, pakkalRows]);

  const pfPakkalSelectedBill = isPf ? String(values?.bill_no ?? "").trim() : "";

  const pfPakkalTotal = useMemo<number>(() => {
    if (!isPf || !pfPakkalSelectedBill) return 0;
    const matches = pakkalRows.filter(
      (p) => String(p?.bill_no ?? "").trim() === pfPakkalSelectedBill,
    );
    if (matches.length === 0) return 0;
    const w = String(values?.weaver ?? "").trim();
    const preferred = w
      ? matches.find((p) => String(p?.weaver ?? "").trim() === w)
      : undefined;
    const src = preferred ?? matches[0];
    const n = Number(src?.pakkal_meter);
    return Number.isFinite(n) ? n : 0;
  }, [isPf, pfPakkalSelectedBill, pakkalRows, values?.weaver]);

  const pfPakkalAllocated = useMemo<number>(() => {
    if (!isPf || !pfPakkalSelectedBill) return 0;
    const initialBill = String((initial as Row)?.bill_no ?? "").trim();
    const initialRow = initial as Row | null;
    const initialMeter =
      initialRow && Array.isArray(initialRow.pakkal_details)
        ? sumPakkalMeter(initialRow.pakkal_details as PakkalDetail[])
        : Number(initialRow?.pakkal_meter) || 0;
    let sum = 0;
    for (const pf of pfRows) {
      if (String(pf?.bill_no ?? "").trim() !== pfPakkalSelectedBill) continue;
      const arr = Array.isArray(pf?.pakkal_details) ? (pf!.pakkal_details as PakkalDetail[]) : null;
      const n = arr !== null ? sumPakkalMeter(arr) : Number(pf?.pakkal_meter);
      if (Number.isFinite(n)) sum += n;
    }
    // Exclude this row's own historical contribution when editing.
    if (mode === "edit" && initialBill === pfPakkalSelectedBill) {
      sum -= initialMeter;
    }
    return sum;
  }, [isPf, pfPakkalSelectedBill, pfRows, initial, mode]);

  const pfPakkalCurrent = isPf
    ? Array.isArray(values?.pakkal_details)
      ? sumPakkalMeter(values!.pakkal_details as PakkalDetail[])
      : Number(values?.pakkal_meter) || 0
    : 0;
  const pfPakkalRemaining = pfPakkalTotal - pfPakkalAllocated - pfPakkalCurrent;
  // Supplier-missing warning intentionally disabled — entries are allowed
  // even when no Pakkal–Supplier record exists yet for the bill.
  const pfPakkalSupplierMissing = false;
  const pfPakkalExceeds =
    isPf && pfPakkalSelectedBill !== "" && pfPakkalRemaining < 0;

  const pfSareesAutoSource: "bellu" | null = (() => {
    if (!isPf) return null;
    const x = values?.bellu;
    const n = typeof x === "number" ? x : x == null || x === "" ? NaN : parseFloat(String(x));
    return Number.isFinite(n) ? "bellu" : null;
  })();
  const pfSareesAutoLocked = pfSareesAutoSource !== null;



  // Hide auto-managed fields from the form
  const editable = columns.filter((c) => {
    if (c.hidden) return false;
    if (c.data_type === "formula") return false;
    if (c.key === "sno") return false;
    if (hideDateField && c.key === "date") return false;
    if (isSize && (c.key === "sizing1_at" || c.key === "sizing2_at" || c.key === "sizing3_at" || c.key === "finished_at")) return false;
    if (isDye && (c.key === "day1_at" || c.key === "day2_at" || c.key === "day3_at")) return false;
    if (isPf && (c.key === "start_date_at" || c.key === "end_date_at")) return false;
    // Kalli is rendered inline alongside Kettu in a single combined row.
    if (isPf && c.key === "kali") return false;
    // Bellu-Kalli is rendered inline alongside Bellu in a single combined row.
    if (isPf && c.key === "bellu_kali") return false;
    if (isYarn && c.key === "amount") return false;
    if (isDisp && (c.key === "design" || c.key === "color" || c.key === "qty")) return false;
    if (isOrd && c.key === "order_no") return false;
    if (isOrd && c.key === "status") return false;
    if (isDisp && c.key === "status") return false;
    if (isDisp && c.key === "dispatch_no") return false;
    if (isOrd && c.key === "agent_name" && String(values?.order_source ?? "") !== "Agent") return false;
    if (isYarn) {
      const inKeys = new Set(["date", "bill_no", "mill", "in_qty", "rate"]);
      const outKeys = new Set(["date", "mill", "out_qty", "out_type"]);
      const allowed = yarnAction === "in" ? inKeys : outKeys;
      if (!allowed.has(c.key)) return false;
    }
    if (isDye) {
      // out_type is replaced by the segmented toggle at the top of the form
      if (c.key === "out_type") return false;
      const inHouseHidden = new Set(["outsource_name", "outsource_amount", "yellow_list"]);
      const outSourceHidden = new Set(["person", "day1", "day2", "day3"]);
      if (dyeAction === "in" && inHouseHidden.has(c.key)) return false;
      if (dyeAction === "out" && outSourceHidden.has(c.key)) return false;
    }
    if (isSize) {
      // source is replaced by the segmented toggle at the top of the form
      if (c.key === "source") return false;
      const inHouseHidden = new Set(["yellow_list", "outsource_name", "outsource_amount"]);
      const outSourceHidden = new Set(["person", "sizing1", "sizing2", "sizing3"]);
      if (sizeAction === "in" && inHouseHidden.has(c.key)) return false;
      if (sizeAction === "out" && outSourceHidden.has(c.key)) return false;
    }
    if (isWp) {
      // type is replaced by the segmented toggle at the top of the form
      if (c.key === "type") return false;
      const t = String(values?.type ?? "");
      // "Inward + Payment" shows every field; pure Inward hides payment fields; pure Payment hides inward + color fields
      if (t === "Inward" && (c.key === "amount_paid" || c.key === "method" || c.key === "txn_id")) return false;
      if (t === "Payment" && (c.key === "sarees_delivered" || c.key === "color")) return false;
      // For inward types the multi-row delivery editor replaces these single fields.
      if ((t === "Inward" || t === "Inward + Payment") && (c.key === "sarees_delivered" || c.key === "hold_meter")) return false;
      // hold_meter only makes sense for auto-created "Pakkal Hold" rows.
      if (t === "Payment" && c.key === "hold_meter") return false;
    }
    if (isPakkal) {
      if (PAKKAL_HIDDEN_ALWAYS.has(c.key)) return false;
      if (pakkalKind === "Weaver" && PAKKAL_SUPPLIER_ONLY.has(c.key)) return false;
      if (pakkalKind === "Supplier" && PAKKAL_WEAVER_ONLY.has(c.key)) return false;
      if (pakkalKind === "Supplier" && PAKKAL_SUPPLIER_HIDDEN_FIELDS.has(c.key)) return false;
      // Derived fields are shown in a dedicated computed panel for Weaver entries,
      // and are not relevant for Supplier entries.
      if (PAKKAL_DERIVED.has(c.key)) return false;
    }
    return true;
  });

  // Field order comes from the DB (columns.sort_order). Admin can change it via
  // the inline "Edit layout" panel or the /app/admin/field-layout settings page.


  const setField = (k: string, v: unknown) => {
    setValues((prev) => {
      const next: Row = { ...prev, [k]: v };
      // Auto-timestamp for sizing
      if (isSize) {
        if (k === "sizing1" || k === "sizing2" || k === "sizing3") {
          const atKey = `${k}_at`;
          const isEmpty = v === null || v === undefined || v === "" || v === 0;
          if (!isEmpty && !next[atKey]) next[atKey] = fmtNow();
          if (isEmpty) {
            next[atKey] = null;
            if (k === "sizing1") {
              next.sizing2 = null; next.sizing2_at = null;
              next.sizing3 = null; next.sizing3_at = null;
              next.finished = false; next.finished_at = null;
            }
            if (k === "sizing2") {
              next.sizing3 = null; next.sizing3_at = null;
              next.finished = false; next.finished_at = null;
            }
            if (k === "sizing3") {
              next.finished = false; next.finished_at = null;
            }
          }
        }
        if (k === "finished") {
          if (v && !next.finished_at) next.finished_at = fmtNow();
          if (!v) next.finished_at = null;
        }
        // Yellow List: strip whitespace, upper-case
        if (k === "yellow_list" && typeof v === "string") {
          next.yellow_list = v.replace(/\s+/g, "").toUpperCase();
        }
        // Toggle In-House vs Out-Source: clear the opposite side's fields
        if (k === "source") {
          if (v === "Out-Source") {
            next.sizing1 = null; next.sizing1_at = null;
            next.sizing2 = null; next.sizing2_at = null;
            next.sizing3 = null; next.sizing3_at = null;
            next.person = null;
          } else if (v === "In-House") {
            next.outsource_name = null;
            next.outsource_amount = null;
          }
        }
      }


      // Production Flow autostamps
      if (isPf) {
        if (k === "start_date") {
          if (v && !next.start_date_at) next.start_date_at = fmtNow();
          if (!v) {
            next.start_date_at = null;
            next.end_date = false;
            next.end_date_at = null;
          }
        }
        if (k === "end_date") {
          if (v && !next.end_date_at) next.end_date_at = fmtNow();
          if (!v) next.end_date_at = null;
        }
        // Strip spaces from bill_no
        if (k === "bill_no" && typeof v === "string") {
          next.bill_no = v.replace(/\s+/g, "");
        }
        // Top-level Bellu is the single source of truth. Derive the first
        // Pakkal Details row's Meter (= bellu × 110) from it, and compute
        // Sarees with the canonical formula sarees = bellu × 20 − 2.
        if (k === "bellu") {
          const toN = (x: unknown) => {
            const n = typeof x === "number" ? x : x == null || x === "" ? NaN : parseFloat(String(x));
            return Number.isFinite(n) ? n : NaN;
          };
          const bN = toN(next.bellu);
          const rows = Array.isArray(next.pakkal_details)
            ? [...(next.pakkal_details as Array<Record<string, unknown>>)]
            : [];
          if (Number.isFinite(bN)) {
            if (rows.length === 0) {
              rows.push({ yarn: "", meter: bN * 110, __autoFromTopBellu: true });
            } else {
              rows[0] = { ...rows[0], meter: bN * 110 };
            }
          } else if (rows.length > 0) {
            const first = rows[0] as Record<string, unknown>;
            const yarnEmpty = !first.yarn || String(first.yarn).trim() === "";
            if (first.__autoFromTopBellu && yarnEmpty) {
              rows.shift();
            } else {
              rows[0] = { ...first, meter: null };
            }
          }
          next.pakkal_details = rows;
          next.sarees = Number.isFinite(bN) ? bN * 20 - 2 : null;
        }


        // Auto-calc Extra Wages and Total Wages (PF):
        //   extra_wages = extra_meters × extra_rate
        //   total_amount = rate_per_saree (Paavu Value) + extra_wages
        //   Extra sarees beyond agreed count are handled separately in Weaver Pay,
        //   not in this stored total.
        {
          const toNum = (x: unknown) => {
            const n = typeof x === "number" ? x : x == null || x === "" ? NaN : parseFloat(String(x));
            return Number.isFinite(n) ? n : 0;
          };
          const r2 = (n: number) => Math.round(n * 100) / 100;
          next.extra_wages = r2(toNum(next.extra_meters) * toNum(next.extra_rate));
          next.rate_per_saree_base = r2(toNum(next.extra_rate) * 5.4);
          next.total_amount = r2(toNum(next.rate_per_saree) + toNum(next.extra_wages));
        }
      }
      // Dye autostamps + cross-locks
      if (isDye) {
        if (k === "day1" || k === "day2" || k === "day3") {
          const atKey = `${k}_at`;
          const isEmpty = v === null || v === undefined || v === "" || v === 0;
          if (!isEmpty && !next[atKey]) next[atKey] = fmtNow();
          if (isEmpty) next[atKey] = null;
        }
        if (k === "out_type") {
          if (v === "Out-Source") {
            // Clear in-house day wages + person
            next.day1 = null; next.day1_at = null;
            next.day2 = null; next.day2_at = null;
            next.day3 = null; next.day3_at = null;
            next.person = null;
          } else if (v === "In-House") {
            // Clear outsource fields when switching to In-House
            next.outsource_name = null;
            next.outsource_amount = null;
          }
        }
      }
      // Weaver Pay: keep bill/page/weaver/design in sync with selected job
      if (isWp) {
        if (k === "bill_no") {
          const newBill = String(v ?? "").trim();
          next.bill_no = newBill;
          // Clear dependent fields when bill changes
          next.pt_no = "";
          next.weaver = "";
          next.design = "";
          next.color = "";
        }
        if (k === "pt_no") {
          const bill = String(next.bill_no ?? "").trim();
          const page = String(v ?? "").trim();
          next.pt_no = page;
          const pf = pfRows.find(
            (r) => String(r.bill_no ?? "").trim() === bill && String(r.pt_no ?? "").trim() === page,
          );
          next.weaver = pf ? String(pf.weaver ?? "") : "";
          next.design = pf ? String(pf.design ?? "") : "";
          const alloc = pf && Array.isArray(pf.colour_alloc) ? (pf.colour_alloc as ColourAlloc[]) : [];
          next.color = alloc
            .map((a) => String(a?.colour ?? "").trim())
            .filter((s) => s.length > 0)
            .join(", ");
        }
        if (k === "type") {
          // Clear fields irrelevant to the chosen type
          if (v === "Inward") {
            next.amount_paid = null;
            next.method = "";
            next.txn_id = "";
            next.deductions = [];
          } else if (v === "Payment") {
            next.sarees_delivered = null;
            next.color = "";
          }
        }
      }

      // Pakkal: Yellow List (bill_no) is captured as-is — no auto-fetch from
      // Production Flow. The user fills Design, Weaver, PT No, etc. manually.
      if (isPakkal && k === "bill_no") {
        next.bill_no = String(v ?? "").trim();
      }



      if (isYarn && (k === "in_qty" || k === "rate")) {
        const inq = Number(next.in_qty) || 0;
        const rate = Number(next.rate) || 0;
        next.amount = inq > 0 && rate > 0 ? Math.round(inq * rate * 100) / 100 : null;
      }
      return next;
    });
  };

  // Group size/colour/description visually under one heading
  const groupedSizeKeys = new Set(["size", "colour", "description"]);
  // Group yarn sub-cat / kettu / kali visually under one heading (Production Flow)
  const groupedYarnKeys = new Set(["yarn_subcat", "kettu", "kali"]);


  async function handleAddOption(col: FormColumn) {
    const value = newOption.trim();
    if (!value || !col.options_list_id) return;
    const existing = optsByList[col.options_list_id] ?? [];
    if (existing.some((v) => v.toLowerCase() === value.toLowerCase())) {
      toast.error("That option already exists");
      return;
    }
    const wantsPhone = col.key === "follow_up_person";
    const phone = newOptionPhone.replace(/\D/g, "");
    if (wantsPhone && phone && phone.length !== 10) {
      toast.error("Phone number must be exactly 10 digits");
      return;
    }
    setAddingSaving(true);
    const metadata = wantsPhone && phone ? { phone } : {};
    const { error } = await supabase
      .from("option_values")
      .insert({ list_id: col.options_list_id, value, sort_order: existing.length, metadata });
    setAddingSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await qc.invalidateQueries({ queryKey: ["option_values"] });
    setField(col.key, value);
    setNewOption("");
    setNewOptionPhone("");
    toast.success(`Added "${value}"`);
  }

  async function handleRenameOption(col: FormColumn, oldVal: string) {
    const value = editingValue.trim();
    if (!value || !col.options_list_id) return;
    if (value === oldVal) { setEditingOption(null); setEditingValue(""); return; }
    const existing = optsByList[col.options_list_id] ?? [];
    if (existing.some((v) => v.toLowerCase() === value.toLowerCase())) {
      toast.error("That option already exists");
      return;
    }
    setOpBusy(true);
    const { error } = await supabase
      .from("option_values")
      .update({ value })
      .eq("list_id", col.options_list_id)
      .eq("value", oldVal);
    setOpBusy(false);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["option_values"] });
    // If the current row had the old value selected, update it
    if (values?.[col.key] === oldVal) setField(col.key, value);
    setEditingOption(null);
    setEditingValue("");
    toast.success(`Renamed to "${value}"`);
  }

  async function handleDeleteOption(col: FormColumn, val: string) {
    if (!col.options_list_id) return;
    if (!confirm(`Delete option "${val}"? This cannot be undone.`)) return;
    setOpBusy(true);
    const { error } = await supabase
      .from("option_values")
      .delete()
      .eq("list_id", col.options_list_id)
      .eq("value", val);
    setOpBusy(false);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["option_values"] });
    if (values?.[col.key] === val) setField(col.key, "");
    toast.success(`Deleted "${val}"`);
  }

  // NOTE: FormShell is intentionally hoisted out of this component (see bottom of file).
  // Defining it inline would give it a new identity on every render, which remounts
  // every form input and causes inputs to lose focus after each keystroke.

  return (
    <FormShell embedded={embedded} open={open} onOpenChange={onOpenChange}>
      {!embedded && (
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {isPakkal
              ? mode === "add"
                ? pakkalKind === "Supplier" ? "Add new supplier entry" : "Add new weaver entry"
                : pakkalKind === "Supplier" ? "Edit supplier entry" : "Edit weaver entry"
              : mode === "add" ? "Add new entry" : "Edit entry"}
          </DialogTitle>
          <DialogDescription>
            {isPakkal ? (
              <>Fill in the details below to {mode === "add" ? "create a new entry" : "update this entry"} for <span className="font-medium text-foreground">{pakkalKind}</span>.</>
            ) : (
              <>
                {mode === "add" ? "Fill in the details below to create a new row in " : "Update the details for this row in "}
                <span className="font-medium text-foreground">{tableName}</span>.
              </>
            )}
            {isSize && isOutSourced && (
              <span className="mt-1 block text-amber-700">Out-Source: enter Outsource Name & Amount; 1st/2nd Sizing & Person are disabled.</span>
            )}
          </DialogDescription>
          {isAdmin && tableId && (
            <div className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLayoutMode((v) => !v)}
              >
                <LayoutGrid className="mr-1.5 h-3.5 w-3.5" />
                {layoutMode ? "Done editing layout" : "Edit field layout"}
              </Button>
            </div>
          )}
        </DialogHeader>
      )}

        {layoutMode && tableId ? (
          <ColumnLayoutEditor tableId={tableId} onClose={() => setLayoutMode(false)} />
        ) : (


        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (embedded && !publicMode) return; // batch parent handles submission

            if (isPf) {
              const kettu = Number(values?.kettu) || 0;
              const kali = Number(values?.kali) || 0;
              const total = kettu * 60 + kali;
              const allocs = Array.isArray(values?.colour_alloc) ? (values!.colour_alloc as ColourAlloc[]) : [];
              const sum = sumAllocKali(allocs);
              if (sum > total) {
                toast.error(`Colour allocation (${sum} Kali) exceeds Total Kali (${total}). Adjust before saving.`);
                return;
              }
              if (allocs.some((a) => !a?.colour || !a?.kali)) {
                toast.error("Each colour row needs both a colour and a Kali amount.");
                return;
              }
              // Pakkal Details in PF is per-design requirement only; no stock guard.
            }
            if (isOrd && ordQtyExceeds) {
              toast.error(`Only ${ordAvailable} in stock for this design/colour.`);
              return;
            }
            if (isOrd) {
              const ph = String(values?.customer_phone ?? "");
              if (ph !== "" && !/^\d{10}$/.test(ph)) {
                toast.error("Contact number must be exactly 10 digits.");
                return;
              }
            }
            if (isYarn) {
              const inq = Number(values?.in_qty) || 0;
              const rate = Number(values?.rate) || 0;
              const amt = inq > 0 && rate > 0 ? Math.round(inq * rate * 100) / 100 : null;
              onSubmit({ ...values, amount: amt });
              return;
            }
            if (isPakkal) {
              const payload: Row = { ...values, entry_type: pakkalKind };
              if (pakkalKind === "Weaver" && pakkalDerived) {
                const d = pakkalDerived;
                payload.per_page_meter = d.perPage || "";
                payload.pakkal_given = d.given || 0;
                payload.pages_full = d.pagesFull || 0;
                payload.last_page_meter = d.lastPage || 0;
                payload.pt_end_page = d.endPage === "" ? "" : d.endPage;
                const excess = d.perPage > 0 ? +(d.supply - d.perPage).toFixed(3) : 0;
                payload.excess_meter = excess;
                payload.hold_after = excess;
              }
              if (pakkalKind === "Supplier") {
                const sets = Array.isArray(values?.pakkal_sets) ? (values!.pakkal_sets as PakkalDetail[]) : [];
                const subtotal = sumPakkalSubtotal(sets);
                const gstPct = Number(values?.gst_percent) || 0;
                const gstAmt = +(subtotal * gstPct / 100).toFixed(2);
                const net = +(subtotal + gstAmt).toFixed(2);
                payload.pakkal_amount = net || 0;
              }
              onSubmit(payload);
              return;
            }
            onSubmit(values);
          }}
          className="space-y-4 py-2"
        >

          {isWp && <WpJobPanel job={wpJob} bill={String(values?.bill_no ?? "")} page={String(values?.pt_no ?? "")} />}

          {isWp && (
            <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-1">
              {(["Inward", "Payment", "Inward + Payment"] as const).map((opt) => (
                <Button
                  key={opt}
                  type="button"
                  variant={wpType === opt ? "default" : "ghost"}
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    setWpType(opt);
                    setValues((prev) => {
                      const next: Record<string, unknown> = { ...prev, type: opt };
                      if (opt === "Inward") {
                        next.amount_paid = null;
                        next.method = "";
                        next.txn_id = "";
                        next.deductions = [];
                      } else if (opt === "Payment") {
                        next.sarees_delivered = null;
                        next.delivery_sets = [];
                        next.color = "";
                      }
                      return next;
                    });
                  }}
                >
                  {opt}
                </Button>
              ))}
            </div>
          )}







          {isYarn && (
            <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-1">
              <Button
                type="button"
                variant={yarnAction === "in" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setYarnAction("in");
                  setValues((prev) => ({ ...prev, out_qty: null, out_type: "" }));
                }}
              >
                Stock In
              </Button>
              <Button
                type="button"
                variant={yarnAction === "out" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setYarnAction("out");
                  setValues((prev) => ({ ...prev, bill_no: "", in_qty: null, rate: null, amount: null }));
                }}
              >
                Stock Out
              </Button>
            </div>
          )}

          {isDye && (
            <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-1">
              <Button
                type="button"
                variant={dyeAction === "in" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setDyeAction("in");
                  setValues((prev) => ({
                    ...prev,
                    out_type: "In-House",
                    outsource_name: null,
                    outsource_amount: null,
                  }));
                }}
              >
                In-House
              </Button>
              <Button
                type="button"
                variant={dyeAction === "out" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setDyeAction("out");
                  setValues((prev) => ({
                    ...prev,
                    out_type: "Out-Source",
                    day1: null, day1_at: null,
                    day2: null, day2_at: null,
                    day3: null, day3_at: null,
                    person: null,
                  }));
                }}
              >
                Out-Source
              </Button>
            </div>
          )}

          {isSize && (
            <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-1">
              <Button
                type="button"
                variant={sizeAction === "in" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setSizeAction("in");
                  setValues((prev) => ({
                    ...prev,
                    source: "In-House",
                    yellow_list: null,
                    outsource_name: null,
                    outsource_amount: null,
                  }));
                }}
              >
                In-House
              </Button>
              <Button
                type="button"
                variant={sizeAction === "out" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setSizeAction("out");
                  setValues((prev) => ({
                    ...prev,
                    source: "Out-Source",
                    sizing1: null, sizing1_at: null,
                    sizing2: null, sizing2_at: null,
                    sizing3: null, sizing3_at: null,
                    person: null,
                  }));
                }}
              >
                Out-Source
              </Button>
            </div>
          )}

          {isPakkal && !lockPakkalKind && (
            <div className="flex gap-2 rounded-md border border-border bg-muted/40 p-1">
              <Button
                type="button"
                variant={pakkalKind === "Weaver" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setPakkalKind("Weaver");
                  setValues((prev) => ({
                    ...prev,
                    entry_type: "Weaver",
                    // Going Supplier → Weaver: drop Supplier-only fields and clear the
                    // supplier-style bill + name so leftover free-text isn't treated as a Yellow List.
                    pakkal_amount: null,
                    gst_percent: null,
                    remarks: null,
                    bill_no: "",
                    weaver: null,
                  }));
                }}
              >
                Weaver
              </Button>
              <Button
                type="button"
                variant={pakkalKind === "Supplier" ? "default" : "ghost"}
                size="sm"
                className="flex-1"
                onClick={() => {
                  setPakkalKind("Supplier");
                  setValues((prev) => ({
                    ...prev,
                    entry_type: "Supplier",
                    // clear Weaver-only fields so stale data + validation errors don't block submit
                    bill_no: "",
                    design: null,
                    pt_no: null,
                    color: null,
                    bellu_type: null,
                    delivery_bill_no: null,
                    weaver: null,
                  }));
                }}
              >
                Supplier
              </Button>
            </div>
          )}

          {isPakkalWeaver && pakkalDerived && (
            <PakkalComputedPanel
              d={pakkalDerived}
              hasDesign={!!String(values?.design ?? "").trim()}
              hasWeaver={!!String(values?.weaver ?? "").trim()}
            />
          )}

          {isPakkalSupplier && (
            <SupplierNetPaymentPanel
              sets={Array.isArray(values?.pakkal_sets) ? (values!.pakkal_sets as PakkalDetail[]) : []}
              gstPercent={Number(values?.gst_percent) || 0}
            />
          )}



          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {editable.map((rawCol) => {
              const __span = ((rawCol.form_col_span ?? 1) as 1 | 2 | 3);
              const __spanCls =
                __span === 3
                  ? "sm:col-span-2 lg:col-span-3"
                  : __span === 2
                    ? "sm:col-span-2 lg:col-span-2"
                    : "";
              const __body = (() => {
              // Pakkal: swap labels per mode, and route the Pakkal Name select to the
              // dedicated "Pakkal Names" option list (so manage-options writes there too).
              let c = rawCol;

              if (isPakkal) {
                const overrides: Partial<FormColumn> = {};
                if (c.key === "bill_no") {
                  overrides.label = pakkalKind === "Supplier" ? "Supplier Bill Number" : "Yellow List (Bill No)";
                }
                if (c.key === "weaver") {
                  overrides.label = pakkalKind === "Supplier" ? "Supplier Name" : "Name of the Weaver";
                  if (pakkalKind === "Supplier") overrides.options_list_id = PAKKAL_SUPPLIERS_LIST_ID;
                }
                if (c.key === "pakkal_meter") overrides.label = "Ends in Meters";
                if (c.key === "ends_count" && pakkalKind === "Supplier") overrides.label = "Number of Ends";
                if (c.key === "bellu_type") overrides.label = "Bellu";
                if (c.key === "pt_no" && pakkalKind === "Weaver") overrides.label = "PT (Starting Page)";
                if (c.key === "pakkal_sets") {
                  overrides.label = pakkalKind === "Supplier"
                    ? "Pakkal Details (Name · Count · Metre · Rate)"
                    : "Pakkal (e.g. 1000 m × 2 sets)";
                }
                if (Object.keys(overrides).length > 0) c = { ...c, ...overrides };
              }

              // PF: make the "ABOVE … SAREE" label track the live Sarees count.
              if (isPf && c.key === "extra_rate") {
                const sN = Number(values?.sarees);
                if (Number.isFinite(sN)) c = { ...c, label: `ABOVE ${sN} SAREE` };
              }


              const seqLocked = isSequentiallyLocked(c.key);
              const outLocked = isOutSourced && outSourceLocked.has(c.key);
              const inLocked = !isOutSourced && inHouseLocked.has(c.key);
              const disabled = seqLocked || outLocked || inLocked;

              const id = `field-${c.id}`;
              const note = seqLocked
                ? (c.key === "sizing2" ? "Enter 1st Sizing amount first"
                   : c.key === "finished" ? (isSize && isOutSourced ? "Enter Outsource Amount first" : "Enter 2nd Sizing amount first")
                   : c.key === "end_date" ? "Tick Start Date first"
                   : "")
                : outLocked ? "N/A for Out-Source"
                : inLocked ? "N/A for In-House" : "";

              const label = (
                <Label htmlFor={id} className="text-[12px] font-semibold text-foreground">
                  {c.label}
                  {c.unit && <span className="ml-1 font-normal text-muted-foreground">({c.unit})</span>}
                  {note && <span className="ml-2 text-[10px] font-normal italic text-muted-foreground">{note}</span>}
                </Label>
              );

              // Show auto-timestamp under sizing/finished/start/end checkboxes
              const tsKey =
                c.key === "sizing1" ? "sizing1_at"
                : c.key === "sizing2" ? "sizing2_at"
                : c.key === "finished" ? "finished_at"
                : c.key === "start_date" ? "start_date_at"
                : c.key === "end_date" ? "end_date_at"
                : null;
              const tsValue = tsKey ? values?.[tsKey] : null;

              // ---- Weaver Pay custom rendering ----
              if (isPf && c.key === "bill_no") {
                const skip = Boolean(values?._skip_pakkal_check);
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="text"
                      inputMode="numeric"
                      placeholder="Enter bill number"
                      value={String(values?.bill_no ?? "")}
                      onChange={(e) => setField("bill_no", e.target.value)}
                      disabled={disabled}
                    />
                    {pfPakkalSupplierMissing && (
                      <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-[11px] text-amber-900">
                        <Checkbox
                          checked={skip}
                          onCheckedChange={(v) => setField("_skip_pakkal_check", v === true)}
                          className="mt-0.5"
                        />
                        <span>
                          Past record — no Pakkal entry exists for Bill{" "}
                          <span className="font-mono font-semibold">{pfPakkalSelectedBill}</span>.
                          Tick to record this Production Flow anyway (skip stock validation).
                        </span>
                      </label>
                    )}
                  </div>
                );
              }
              if (isWp && c.key === "bill_no") {
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <SearchableSelect
                      id={id}
                      value={String(values?.bill_no ?? "")}
                      onChange={(v) => setField("bill_no", v)}
                      options={wpBillOptions}
                      emptyText={wpBillOptions.length === 0 ? "No Bill Nos in Production Flow yet" : "No matches"}
                    />
                  </div>
                );
              }
              if (isPakkal && c.key === "bill_no") {
                if (pakkalKind === "Supplier") {
                  return (
                    <div key={c.id} className="space-y-1.5">
                      {label}
                      <Input
                        id={id}
                        type="text"
                        placeholder="Enter supplier bill number"
                        value={String(values?.bill_no ?? "")}
                        onChange={(e) => setField("bill_no", e.target.value)}
                      />
                    </div>
                  );
                }
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="text"
                      placeholder="Enter Yellow List bill number"
                      value={String(values?.bill_no ?? "")}
                      onChange={(e) => setField("bill_no", e.target.value)}
                    />
                  </div>
                );
              }
              if (isPakkal && pakkalKind === "Supplier" && c.key === "pakkal_amount") {
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
                      <Input
                        id={id}
                        type="number"
                        step="any"
                        placeholder="Enter pakkal amount"
                        className="pl-7"
                        value={values?.pakkal_amount == null ? "" : String(values.pakkal_amount)}
                        onChange={(e) => setField("pakkal_amount", e.target.value === "" ? null : parseFloat(e.target.value))}
                      />
                    </div>
                  </div>
                );
              }
              if (isPakkal && pakkalKind === "Supplier" && c.key === "remarks") {
                return null;
              }
              if (isWp && c.key === "pt_no") {
                const bill = String(values?.bill_no ?? "").trim();
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <SearchableSelect
                      id={id}
                      value={String(values?.pt_no ?? "")}
                      onChange={(v) => setField("pt_no", v)}
                      options={wpPageOptions}
                      disabled={!bill}
                      emptyText={!bill ? "Pick a Bill No first" : wpPageOptions.length === 0 ? "No Page Nos for this Bill" : "No matches"}
                    />
                  </div>
                );
              }
              if (isWp && (c.key === "weaver" || c.key === "design" || c.key === "color")) {
                const val =
                  c.key === "weaver"
                    ? wpJob?.weaver
                    : c.key === "design"
                      ? wpJob?.design
                      : wpJob?.colors;
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <div className="flex h-10 items-center rounded-md border border-input bg-[#f1f5f9] px-3 text-sm text-foreground">
                      {val ? val : <span className="text-muted-foreground">Auto-filled from job</span>}
                    </div>
                  </div>
                );
              }


              if (isDisp && c.key === "order_no") {
                const opts = dispOrderOptions.map((o) => o.label);
                const reverse = new Map(dispOrderOptions.map((o) => [o.label, o.value]));
                const currentLabel =
                  dispOrderOptions.find((o) => o.value === String(values?.order_no ?? ""))?.label ?? "";
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <SearchableSelect
                      id={id}
                      value={currentLabel}
                      onChange={(v) => applyOrderToDispatch(reverse.get(v) ?? "")}
                      options={opts}
                      emptyText="No orders found"
                      placeholder="Pick an order…"
                    />
                    <div className="text-[10px] italic text-muted-foreground">
                      Buyer, City and Design auto-fill from the selected order
                    </div>
                  </div>
                );
              }

              if ((isOrd || isDisp) && c.key === "color") {
                const opts = ordColoursInStock.map((x) => `${x.color} · ${x.stock} in stock`);
                const reverse = new Map(opts.map((o, i) => [o, ordColoursInStock[i].color]));
                const currentLabel =
                  opts.find((o) => reverse.get(o) === String(values?.color ?? "")) ?? "";
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <SearchableSelect
                      id={id}
                      value={currentLabel}
                      onChange={(v) => setField("color", reverse.get(v) ?? "")}
                      options={opts}
                      disabled={!ordSelectedDesign}
                      emptyText={
                        !ordSelectedDesign
                          ? "Pick a Design first"
                          : "No colours in stock for this design"
                      }
                    />
                    <div className="text-[10px] italic text-muted-foreground">
                      Only colours with available inventory are shown
                    </div>
                  </div>
                );
              }

              if ((isOrd || isDisp) && c.key === "qty") {
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="number"
                      min={0}
                      max={ordAvailable || undefined}
                      value={values?.qty == null ? "" : String(values.qty)}
                      onChange={(e) => setField("qty", e.target.value === "" ? "" : Number(e.target.value))}
                      className={ordQtyExceeds ? "border-destructive" : ""}
                    />
                    <div className={`text-[10px] italic ${ordQtyExceeds ? "text-destructive" : "text-muted-foreground"}`}>
                      {values?.color
                        ? ordQtyExceeds
                          ? `Only ${ordAvailable} in stock — reduce quantity`
                          : `Available: ${ordAvailable}`
                        : "Pick a Color to see available stock"}
                    </div>
                  </div>
                );
              }

              if (isOrd && c.key === "customer_phone") {
                const phone = String(values?.customer_phone ?? "");
                const ok = phone === "" || /^\d{10}$/.test(phone);
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      placeholder="10-digit mobile number"
                      value={phone}
                      onChange={(e) => setField("customer_phone", e.target.value.replace(/\D/g, "").slice(0, 10))}
                      className={ok ? "" : "border-destructive"}
                    />
                    {!ok && (
                      <div className="text-[10px] italic text-destructive">Enter exactly 10 digits</div>
                    )}
                  </div>
                );
              }

              if (isOrd && c.key === "gstin") {
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="text"
                      maxLength={15}
                      placeholder="22ABCDE1234F1Z5"
                      value={String(values?.gstin ?? "")}
                      onChange={(e) => setField("gstin", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                      className="uppercase"
                    />
                  </div>
                );
              }




              // "Bellu" input for Production Flow (standalone — Bellu-Kalli inputs removed per request).
              if (isPf && c.key === "bellu") {
                return (
                  <div key={c.id} className="space-y-1.5">
                    <Label htmlFor={id} className="text-[12px] font-semibold text-foreground">Bellu</Label>
                    <Input
                      id={id}
                      type="number"
                      step="any"
                      value={values?.bellu == null ? "" : String(values.bellu)}
                      onChange={(e) => setField("bellu", e.target.value === "" ? null : parseFloat(e.target.value))}
                    />
                    <div className="text-[10px] italic text-muted-foreground">1 Bellu = 60 Kalli</div>
                  </div>
                );
              }



              // Combined "Kettu & Kalli" row for Production Flow: two inputs + read-only Total Kalli.
              if (isPf && c.key === "kettu") {
                const kettuVal = Number(values?.kettu) || 0;
                const kaliVal = Number(values?.kali) || 0;
                const totalKalli = kettuVal * 60 + kaliVal;
                return (
                  <div key={c.id} className="sm:col-span-2 lg:col-span-3">
                    <div className="grid grid-cols-3 gap-3 rounded-md border border-border/60 bg-muted/20 p-3">
                      <div className="space-y-1.5">
                        <Label htmlFor={id} className="text-[12px] font-semibold text-foreground">Kettu</Label>
                        <Input
                          id={id}
                          type="number"
                          step="any"
                          value={values?.kettu == null ? "" : String(values.kettu)}
                          onChange={(e) => setField("kettu", e.target.value === "" ? null : parseFloat(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`${id}-kali`} className="text-[12px] font-semibold text-foreground">Kalli</Label>
                        <Input
                          id={`${id}-kali`}
                          type="number"
                          step="any"
                          value={values?.kali == null ? "" : String(values.kali)}
                          onChange={(e) => setField("kali", e.target.value === "" ? null : parseFloat(e.target.value))}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[12px] font-semibold text-foreground">Total Kalli</Label>
                        <Input
                          type="number"
                          readOnly
                          className="cursor-not-allowed bg-muted/40"
                          title="Auto · Kettu × 60 + Kalli"
                          value={String(totalKalli)}
                        />
                        <div className="text-[10px] italic text-muted-foreground">1 Kettu = 60 Kalli</div>
                      </div>
                    </div>
                  </div>
                );
              }

              if (c.data_type === "color_alloc") {
                const opts = c.options_list_id ? (optsByList[c.options_list_id] ?? []) : [];
                const kettu = Number(values?.kettu) || 0;
                const kali = Number(values?.kali) || 0;
                const total = kettu * 60 + kali;
                return (
                  <div key={c.id} className="space-y-1.5 sm:col-span-2">
                    {label}
                    <ColourAllocationEditor
                      value={(values?.[c.key] as ColourAlloc[] | null | undefined) ?? []}
                      onChange={(next) => setField(c.key, next)}
                      options={opts}
                      totalKali={total}
                      disabled={disabled}
                    />
                  </div>
                );
              }

              if (c.data_type === "pakkal_details") {
                return (
                  <div key={c.id} className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                    {label}
                    <PakkalDetailsEditor
                      value={(values?.[c.key] as PakkalDetail[] | null | undefined) ?? []}
                      onChange={(next) => setField(c.key, next)}
                      disabled={disabled}
                      withRate={isPakkalSupplier && c.key === "pakkal_sets"}
                    />

                    {/* Pakkal Details in Production Flow is the per-design requirement,
                        not a stock allocation. No total/allocated/remaining breakdown. */}
                  </div>
                );
              }

              if (c.data_type === "ord_items") {
                const opts = c.options_list_id ? (optsByList[c.options_list_id] ?? []) : [];
                const itemsVal = (values?.[c.key] as OrdItem[] | null | undefined) ?? [];
                const subtotal = sumOrdItemsAmount(itemsVal);
                const gstPct = Number(values?.gst_percent) || 0;
                const gstAmt = +(subtotal * gstPct / 100).toFixed(2);
                const netTotal = +(subtotal + gstAmt).toFixed(2);
                const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
                return (
                  <div key={c.id} className="space-y-2 sm:col-span-2 lg:col-span-3">
                    {label}
                    <OrdItemsEditor
                      value={itemsVal}
                      onChange={(next) => setField(c.key, next)}
                      designOptions={opts}
                      disabled={disabled}
                    />
                    <div className="rounded-md border border-input bg-muted/30 p-3">
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Subtotal</div>
                          <div className="mt-0.5 font-semibold tabular-nums">{fmt(subtotal)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">GST ({gstPct}%)</div>
                          <div className="mt-0.5 font-semibold tabular-nums">{fmt(gstAmt)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Net Total</div>
                          <div className="mt-0.5 font-bold text-foreground tabular-nums">{fmt(netTotal)}</div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              }

              if (c.data_type === "disp_items") {
                const opts = c.options_list_id ? (optsByList[c.options_list_id] ?? []) : [];
                const itemsVal = (values?.[c.key] as DispItem[] | null | undefined) ?? [];
                const total = sumDispItemsQty(itemsVal);
                const selectedOrder = dispOrderOptions.find(
                  (o) => o.value === String(values?.order_no ?? ""),
                )?.row;
                const orderRateMap = new Map<string, number>();
                const orderItems = Array.isArray(selectedOrder?.items)
                  ? (selectedOrder!.items as Array<{ design?: string; rate?: number | null }>)
                  : [];
                for (const it of orderItems) {
                  const d = String(it?.design ?? "").trim();
                  const rate = Number(it?.rate);
                  if (d && Number.isFinite(rate)) orderRateMap.set(d, rate);
                }
                const totalAmount = sumDispItemsAmount(itemsVal, orderRateMap);
                const fmt = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
                return (
                  <div key={c.id} className="space-y-2 sm:col-span-2 lg:col-span-3">
                    {label}
                    <DispItemsEditor
                      value={itemsVal}
                      onChange={(next) => setField(c.key, next)}
                      designOptions={opts}
                      stockMap={ordStock}
                      rateMap={orderRateMap}
                      disabled={disabled}
                    />
                    <div className="rounded-md border border-input bg-muted/30 p-3 text-xs">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total pieces:</span>{" "}
                      <span className="font-semibold tabular-nums">{total}</span>
                      {orderRateMap.size > 0 ? (
                        <>
                          <span className="mx-3 text-muted-foreground/50">·</span>
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total amount:</span>{" "}
                          <span className="font-semibold tabular-nums">{fmt(totalAmount)}</span>
                        </>
                      ) : null}
                      <span className="ml-3 text-[10px] italic text-muted-foreground">
                        Rates come from the selected order — amount = qty × order rate per design.
                      </span>
                    </div>
                  </div>
                );
              }





              if (c.data_type === "checkbox") {
                return (
                  <div key={c.id} className="flex flex-col gap-1 rounded-md border border-input bg-background px-3 py-2.5 sm:col-span-1">
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id={id}
                        checked={!!values?.[c.key]}
                        disabled={disabled}
                        onCheckedChange={(v) => setField(c.key, !!v)}
                      />
                      {label}
                    </div>
                    {tsKey && tsValue ? (
                      <div className="pl-7 text-[10px] text-muted-foreground">Logged: {String(tsValue)}</div>
                    ) : null}
                  </div>
                );
              }

              if (c.data_type === "select") {
                const opts = c.options_list_id ? (optsByList[c.options_list_id] ?? []) : [];
                const current = String(values?.[c.key] ?? "");
                const displayOpts = current && !opts.includes(current) ? [current, ...opts] : opts;
                const canManage = !!c.options_list_id && !publicMode;
                const isManaging = managingFor === c.id;
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1">
                        <SearchableSelect
                          id={id}
                          value={current}
                          onChange={(v) => setField(c.key, v)}
                          options={displayOpts}
                          disabled={disabled}
                          emptyText={displayOpts.length === 0 ? "No options yet" : "No matches"}
                        />
                      </div>
                      {canManage && (
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          disabled={disabled}
                          onClick={() => {
                            setManagingFor(isManaging ? null : c.id);
                            setNewOption("");
                            setNewOptionPhone("");
                            setEditingOption(null);
                            setEditingValue("");
                          }}
                          title="Manage options"
                          className="h-9 w-9 shrink-0"
                        >
                          <Settings2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    {isManaging && (
                      <div className="space-y-2 rounded-md border border-input bg-[#f8fafc] p-2">
                        <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-foreground">
                          Manage {c.label} options
                        </div>
                        {/* Existing options list with edit/delete */}
                        {opts.length === 0 ? (
                          <div className="px-1 py-1 text-xs text-muted-foreground">No options yet.</div>
                        ) : (
                          <div className="max-h-44 space-y-1 overflow-y-auto">
                            {opts.map((o) => {
                              const isEditing = editingOption === `${c.id}::${o}`;
                              return (
                                <div key={o} className="flex items-center gap-1.5 rounded-md bg-background px-1.5 py-1">
                                  {isEditing ? (
                                    <>
                                      <Input
                                        autoFocus
                                        value={editingValue}
                                        onChange={(e) => setEditingValue(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") { e.preventDefault(); handleRenameOption(c, o); }
                                          if (e.key === "Escape") { setEditingOption(null); setEditingValue(""); }
                                        }}
                                        className="h-8 flex-1"
                                      />
                                      <Button
                                        type="button"
                                        size="icon"
                                        disabled={opBusy || !editingValue.trim()}
                                        onClick={() => handleRenameOption(c, o)}
                                        className="h-8 w-8 shrink-0 bg-[#0f1b3d] hover:bg-[#1e3a5f]"
                                        title="Save"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        onClick={() => { setEditingOption(null); setEditingValue(""); }}
                                        className="h-8 w-8 shrink-0"
                                        title="Cancel"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  ) : (
                                    <>
                                      <div className="flex-1 truncate text-sm text-foreground">{o}</div>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        onClick={() => { setEditingOption(`${c.id}::${o}`); setEditingValue(o); }}
                                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                                        title="Rename"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        disabled={opBusy}
                                        onClick={() => handleDeleteOption(c, o)}
                                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                                        title="Delete"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {/* Add new */}
                        <div className="space-y-1.5 border-t border-input/60 pt-2">
                          <div className="flex items-center gap-1.5">
                            <Input
                              placeholder={`New ${c.label.toLowerCase()}…`}
                              value={newOption}
                              onChange={(e) => setNewOption(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") { e.preventDefault(); handleAddOption(c); }
                              }}
                              className="h-8 flex-1"
                            />
                            <Button
                              type="button"
                              size="icon"
                              disabled={addingSaving || !newOption.trim()}
                              onClick={() => handleAddOption(c)}
                              className="h-8 w-8 shrink-0 bg-[#0f1b3d] hover:bg-[#1e3a5f]"
                              title="Add"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              onClick={() => { setManagingFor(null); setNewOption(""); setNewOptionPhone(""); setEditingOption(null); setEditingValue(""); }}
                              className="h-8 w-8 shrink-0"
                              title="Close"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          {c.key === "follow_up_person" && (
                            <Input
                              placeholder="Mobile number (10 digits, for WhatsApp — not shown in dropdown)"
                              value={newOptionPhone}
                              inputMode="numeric"
                              maxLength={10}
                              onChange={(e) => setNewOptionPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") { e.preventDefault(); handleAddOption(c); }
                              }}
                              className="h-8"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              if (c.data_type === "number") {
                const tsKeyForNum =
                  isDye && (c.key === "day1" || c.key === "day2" || c.key === "day3") ? `${c.key}_at`
                  : isSize && (c.key === "sizing1" || c.key === "sizing2" || c.key === "sizing3") ? `${c.key}_at`
                  : null;
                const dyeTs = tsKeyForNum ? values?.[tsKeyForNum] : null;
                const pfSareesLock = isPf && c.key === "sarees" && pfSareesAutoLocked;
                const pfAutoLock = isPf && (c.key === "extra_wages" || c.key === "total_amount" || c.key === "rate_per_saree_base");
                const lockedForPf = pfSareesLock || pfAutoLock;
                const lockHint =
                  pfSareesLock
                    ? "Auto · top-level Bellu (×60 + Kalli) × 20 − 2  ·  or Pakkal Details Bellu × 20 − 2"
                    : isPf && c.key === "extra_wages"
                      ? "Auto · Extra Meters × Extra Rate"
                      : isPf && c.key === "total_amount"
                        ? "Auto · Paavu Value + Extra Wages  ·  Excess sarees added in Weaver Pay"
                        : isPf && c.key === "rate_per_saree_base"
                          ? "Auto · Above-78 Rate × 5.40"
                          : undefined;

                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="number"
                      step="any"
                      disabled={disabled}
                      readOnly={lockedForPf}
                      className={lockedForPf ? "cursor-not-allowed bg-muted/40" : undefined}
                      title={lockHint}
                      value={values?.[c.key] === null || values?.[c.key] === undefined ? "" : (lockedForPf && typeof values?.[c.key] === "number" ? String(Math.round((values[c.key] as number) * 100) / 100) : String(values?.[c.key]))}
                      onChange={(e) => {
                        if (lockedForPf) return;
                        const raw = e.target.value;
                        const parsed = raw === "" ? null : parseFloat(raw);
                        setField(c.key, parsed);
                      }}
                    />
                    {lockHint && lockedForPf && (
                      <div className="text-[10px] italic text-muted-foreground">
                        {lockHint}
                      </div>
                    )}
                    {/* Helper sub-labels for PF rate fields 11 & 12 */}
                    {isPf && c.key === "extra_rate" && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">FOR 1 METER</div>
                    )}
                    {isPf && c.key === "rate_per_saree_base" && (
                      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">FOR 5.40 mts.</div>
                    )}
                    {dyeTs ? (
                      <div className="text-[10px] text-muted-foreground">Logged: {String(dyeTs)}</div>
                    ) : null}
                    {/* Pakkal Meter in Production Flow is just the per-design requirement. */}
                  </div>
                );
              }

              if (c.data_type === "date") {
                return (
                  <div key={c.id} className="space-y-1.5">
                    {label}
                    <Input
                      id={id}
                      type="date"
                      disabled={disabled}
                      value={String(values?.[c.key] ?? "")}
                      onChange={(e) => setField(c.key, e.target.value)}
                    />
                  </div>
                );
              }

              return (
                <div key={c.id} className="space-y-1.5">
                  {label}
                  <Input
                    id={id}
                    type="text"
                    disabled={disabled}
                    value={String(values?.[c.key] ?? "")}
                    onChange={(e) => setField(c.key, e.target.value)}
                  />
                </div>
              );
              })();
              const showDeliveriesAfter =
                isWp &&
                rawCol.key === "color" &&
                (wpType === "Inward" || wpType === "Inward + Payment");
              const showDeductionsAfter =
                isWp &&
                rawCol.key === "amount_paid" &&
                (wpType === "Payment" || wpType === "Inward + Payment");
              return (
                <React.Fragment key={rawCol.id}>
                  <div className={__spanCls}>
                    {__body}
                  </div>
                  {showDeliveriesAfter && (
                    <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Deliveries (replaces Sarees / Hold)
                      </div>
                      <WpDeliveryEditor
                        value={values?.delivery_sets as DeliverySet[] | undefined}
                        onChange={(next) => {
                          setValues((prev) => ({
                            ...prev,
                            delivery_sets: next,
                            sarees_delivered: sumDeliverySarees(next) || null,
                          }));
                        }}
                        disabled={saving}
                      />
                    </div>
                  )}
                  {showDeductionsAfter && (
                    <div className="space-y-1 sm:col-span-2 lg:col-span-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Deductions (subtracted from Total Due)
                      </div>
                      <WpDeductionsEditor
                        value={values?.deductions as Deduction[] | undefined}
                        onChange={(next) => {
                          setValues((prev) => ({ ...prev, deductions: next }));
                        }}
                        disabled={saving}
                      />
                    </div>
                  )}
                </React.Fragment>
              );
            })}

          </div>





          {(!embedded || publicMode) && (
            <DialogFooter>
              {!embedded && (
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
              )}
              <Button type="submit" disabled={saving || (isOrd && ordQtyExceeds) || pfPakkalExceeds} className="bg-[#0f1b3d] hover:bg-[#1e3a5f] text-white">
                {saving ? "Saving…" : mode === "add" ? "Add entry" : "Save changes"}
              </Button>
            </DialogFooter>
          )}
        </form>
        )}
    </FormShell>
  );
}

function FormShell({
  embedded,
  open,
  onOpenChange,
  children,
}: {
  embedded: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  children: React.ReactNode;
}) {
  if (embedded) return <div className="space-y-3">{children}</div>;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl lg:max-w-3xl xl:max-w-4xl">
        {children}
      </DialogContent>
    </Dialog>
  );
}

function PakkalComputedPanel({
  d,
  hasDesign,
  hasWeaver,
}: {
  d: { perPage: number; given: number; holdBefore: number; supply: number; pagesFull: number; lastPage: number; endPage: number | ""; perYarn: { yarn: string; required: number; given: number; excess: number }[]; holdByYarn: { yarn: string; meters: number }[] };
  hasDesign: boolean;
  hasWeaver: boolean;
}) {
  const ready = d.perPage > 0;
  const excess = ready ? +(d.supply - d.perPage).toFixed(3) : 0;
  const balancePages = ready && d.holdBefore > 0 ? Math.floor(d.holdBefore / d.perPage) : 0;
  return (
    <div className="rounded-lg border border-[#1e3a5f]/30 bg-gradient-to-br from-[#0f1b3d] to-[#1e3a5f] p-3 text-white">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#9bb8d4]">Pakkal Calculation</div>
          <div className="font-display text-sm font-bold">
            {ready
              ? `Per page: ${d.perPage} m (from Production Flow)`
              : hasDesign && hasWeaver
                ? "No matching Production Flow entry for this Design + Weaver"
                : "Pick Design + Weaver to load per-page requirement"}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-right text-[10px]">
          <Cell label="Given (m)" value={d.given} />
          <Cell label="Hold Before (m)" value={d.holdBefore} />
          <Cell label="Supply (m)" value={d.supply} />
        </div>
      </div>
      {hasDesign && hasWeaver && d.holdBefore > 0 && (
        <div className="mt-3 rounded-md border border-amber-300/40 bg-amber-400/10 px-3 py-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">
            Available Balance from Previous Pakkal
          </div>
          <div className="font-display text-base font-bold text-amber-50">
            {d.holdBefore} m available
            {balancePages > 0 && (
              <span className="ml-2 text-xs font-normal text-amber-200/90">
                · covers {balancePages} full page{balancePages > 1 ? "s" : ""} at {d.perPage} m/page
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-amber-100/80">
            You can leave Pakkal Sets empty to consume from this balance, or add more to combine.
          </div>
          {d.holdByYarn.length > 0 && (
            <div className="mt-2 rounded border border-amber-300/30 bg-amber-400/5 p-1.5">
              <div className="mb-1 px-1 text-[9px] font-semibold uppercase tracking-wider text-amber-200/90">
                Breakdown by Pakkal
              </div>
              <div className="space-y-0.5">
                {d.holdByYarn.map((y) => (
                  <div
                    key={y.yarn}
                    className="grid grid-cols-[1fr_auto] items-center gap-2 px-1 text-xs tabular-nums text-amber-50"
                  >
                    <span className="truncate">{y.yarn}</span>
                    <span className="font-semibold">{y.meters > 0 ? `+${y.meters}` : y.meters} m</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {ready && (
        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 sm:grid-cols-4">
          <Cell label="Full Pages" value={d.pagesFull} />
          <Cell label="Last Page (m)" value={d.lastPage} />
          <Cell label="End Page" value={d.endPage === "" ? "—" : d.endPage} />
          <Cell label="Excess / Hold (m)" value={excess} />
        </div>
      )}
      {d.perYarn.length > 0 && (
        <div className="mt-3 rounded-md border border-white/10 bg-white/5 p-2">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#9bb8d4]">
            Per-Pakkal Breakdown (Given vs PF Requirement)
          </div>
          <div className="grid grid-cols-[1fr_70px_90px_80px] gap-2 px-1 text-[10px] uppercase tracking-wider text-[#9bb8d4]">
            <div>Pakkal</div>
            <div className="text-right">Req/page (m)</div>
            <div className="text-right">Given (m)</div>
            <div className="text-right">Excess (m)</div>
          </div>
          <div className="mt-1 space-y-0.5">
            {d.perYarn.map((y) => (
              <div
                key={y.yarn}
                className="grid grid-cols-[1fr_70px_90px_80px] items-center gap-2 rounded px-1 py-0.5 text-xs tabular-nums hover:bg-white/5"
              >
                <div className="truncate font-medium text-white">{y.yarn}</div>
                <div className="text-right text-[#cbd5e1]">{y.required || 0}</div>
                <div className="text-right text-[#cbd5e1]">{y.given || 0}</div>
                <div
                  className={`text-right font-semibold ${
                    y.excess > 0 ? "text-amber-300" : y.excess < 0 ? "text-rose-300" : "text-emerald-300"
                  }`}
                >
                  {y.excess > 0 ? `+${y.excess}` : y.excess}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Cell({ label, value }: { label: string; value: number | string }) {
  return (
    <div>
      <div className="uppercase tracking-wider text-[#9bb8d4]">{label}</div>
      <div className="font-display text-sm font-bold tabular-nums">{value}</div>
    </div>
  );
}

function inr(n: number): string {
  const sign = n < 0 ? "-" : "";
  return `${sign}₹${Math.round(Math.abs(n)).toLocaleString("en-IN")}`;
}

function SupplierNetPaymentPanel({
  sets,
  gstPercent,
}: {
  sets: PakkalDetail[];
  gstPercent: number;
}) {
  const subtotal = sumPakkalSubtotal(sets);
  const gstAmt = +(subtotal * gstPercent / 100).toFixed(2);
  const net = +(subtotal + gstAmt).toFixed(2);
  const fmt = (n: number) =>
    `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  return (
    <div className="rounded-md border border-emerald-200/50 bg-emerald-50/40 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
      <div className="mb-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-300">
        Payment Summary
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Subtotal</div>
          <div className="font-display text-sm font-bold tabular-nums">{fmt(subtotal)}</div>
          <div className="text-[10px] text-muted-foreground">Σ count × rate</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">GST %</div>
          <div className="font-display text-sm font-bold tabular-nums">{gstPercent || 0}%</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">GST Amount</div>
          <div className="font-display text-sm font-bold tabular-nums">{fmt(gstAmt)}</div>
        </div>
        <div>
          <div className="text-[10px] uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Net Payment</div>
          <div className="font-display text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{fmt(net)}</div>
        </div>
      </div>
    </div>
  );
}


function WpJobPanel({
  job,
  bill,
  page,
}: {
  job: {
    weaver: string;
    design: string;
    agreed: number;
    paavu: number;
    extraRate: number;
    extraSarees: number;
    extraAmount: number;
    deductions: number;
    totalDue: number;
    balance: number;
    paid: number;
    date: string;
    delivered?: number;
    remaining?: number;
  } | null;
  bill: string;
  page: string;
}) {
  if (!bill && !page) {
    return (
      <div className="rounded-md border border-dashed border-border bg-muted/40 p-3 text-[11px] text-muted-foreground">
        Pick a <span className="font-semibold text-foreground">Bill No</span> and{" "}
        <span className="font-semibold text-foreground">Page No</span> to load the job.
      </div>
    );
  }
  if (!job) {
    return (
      <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
        No Production Flow job found for Bill <span className="font-mono">{bill || "—"}</span> · Page{" "}
        <span className="font-mono">{page || "—"}</span>.
      </div>
    );
  }
  const fmt2 = (n: number) => {
    const r = Math.round((Number(n) || 0) * 100) / 100;
    return String(r);
  };
  const delivered = job.delivered ?? 0;
  const remaining = job.remaining ?? Math.max(0, job.agreed - delivered);
  return (
    <div className="rounded-lg border border-[#1e3a5f]/30 bg-gradient-to-br from-[#0f1b3d] to-[#1e3a5f] p-3 text-white">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#9bb8d4]">Job</div>
          <div className="font-display text-sm font-bold">{job.design || "(no design)"}</div>
          <div className="mt-0.5 text-[10px] text-[#9bb8d4]">
            {job.weaver || "(no weaver)"} {job.date && `· ${job.date}`}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-right text-[10px]">
          <div>
            <div className="uppercase tracking-wider text-[#9bb8d4]">Agreed</div>
            <div className="font-display text-sm font-bold tabular-nums">{job.agreed}</div>
          </div>
          <div>
            <div className="uppercase tracking-wider text-[#9bb8d4]">Delivered</div>
            <div className="font-display text-sm font-bold tabular-nums">
              {fmt2(delivered)}
              {job.extraSarees > 0 && (
                <span className="ml-1 text-[#FFB199]">(+{fmt2(job.extraSarees)})</span>
              )}
            </div>
          </div>
          <div>
            <div className="uppercase tracking-wider text-emerald-300">Remaining</div>
            <div className={`font-display text-sm font-bold tabular-nums ${remaining > 0 ? "text-emerald-300" : "text-[#9bb8d4]"}`}>
              {fmt2(remaining)}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-white/10 pt-2 text-[10px] sm:grid-cols-5">
        <PanelKV label="Paavu" value={inr(job.paavu)} />
        {job.extraAmount > 0 && (
          <PanelKV
            label={`Extra (${fmt2(job.extraSarees)} × ${inr(job.extraRate)})`}
            value={`+${inr(job.extraAmount)}`}
            accent="#FFB199"
          />
        )}

        {job.deductions > 0 && (
          <PanelKV label="Deductions" value={`-${inr(job.deductions)}`} accent="#FFB199" />
        )}
        <PanelKV label="Total Due" value={inr(job.totalDue)} />
        <PanelKV label="Paid" value={inr(job.paid)} />
        <PanelKV
          label="Balance"
          value={inr(job.balance)}
          accent={Math.abs(job.balance) < 0.5 ? "#9FE1CB" : "#FFB199"}
        />
      </div>
    </div>
  );
}

function PanelKV({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div>
      <div className="uppercase tracking-wider text-[#9bb8d4]">{label}</div>
      <div
        className="font-display text-sm font-bold tabular-nums"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
    </div>
  );
}
