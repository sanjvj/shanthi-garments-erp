import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const STATUS_OPTIONS = ["Work in Progress", "Finished"] as const;
export type StatusOption = (typeof STATUS_OPTIONS)[number];

export const REMARKS_OPTIONS = ["Match", "Unmatch"] as const;
export type RemarksOption = string;
const REMARKS_FALLBACK: readonly string[] = REMARKS_OPTIONS;

export function deriveStatus(values: Record<string, unknown>): StatusOption {
  const qty = Number(values.qty) || 0;
  const finished = Number(values.finished) || 0;
  const explicit = String(values.status ?? "").trim();
  if (explicit === "Finished") return "Finished";
  if (qty > 0 && finished >= qty) return "Finished";
  // Any other value — including legacy "1st/2nd/3rd Process" or empty —
  // collapses to Work in Progress for display.
  return "Work in Progress";
}

function statusTone(s: StatusOption): string {
  switch (s) {
    case "Work in Progress":
      return "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30";
    case "Finished":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
  }
}

function fmtDate(v: unknown): string {
  if (!v) return "—";
  try {
    const d = new Date(String(v));
    if (Number.isNaN(d.getTime())) return String(v);
    return format(d, "dd MMM yyyy");
  } catch {
    return String(v);
  }
}

type Row = { id: string; values: Record<string, unknown> };

type Props = {
  tableId: string;
  rows: Row[];
  onEdit: (rowId: string, raw: Record<string, unknown>) => void;
  onDelete: (rowId: string) => void;
  remarksOptions?: string[];
  canEdit?: boolean;
};

const REMARKS_NONE = "__none__";

export function DyingStatusView({ tableId, rows, onEdit, onDelete, remarksOptions, canEdit = true }: Props) {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const patchRow = async (
    row: Row,
    patch: Record<string, unknown>,
    successMsg: string,
  ) => {
    setBusyId(row.id);
    const next = { ...(row.values ?? {}), ...patch };
    const { error } = await supabase
      .from("data_rows")
      .update({ values: next as never })
      .eq("id", row.id);
    setBusyId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(successMsg);
    qc.invalidateQueries({ queryKey: ["data_rows", tableId] });
    qc.invalidateQueries({ queryKey: ["widget_rows"] });
    qc.invalidateQueries({ queryKey: ["widget_kpi_rows"] });
  };

  const updateStatus = async (row: Row, next: StatusOption) => {
    const v = row.values ?? {};
    const qty = Number(v.qty) || 0;
    const patch: Record<string, unknown> = { status: next };
    if (next === "Finished") {
      patch.finished = qty;
      patch.finished_at = new Date().toISOString();
    } else {
      // Work in Progress — clear stage process and restore finished if previously closed.
      patch.process = "";
      const prevFinished = Number(v.finished) || 0;
      if (qty > 0 && prevFinished >= qty) patch.finished = 0;
    }
    await patchRow(row, patch, `Status set to ${next}`);
  };

  const updateRemarks = async (row: Row, next: RemarksOption) => {
    await patchRow(row, { remarks: next }, next ? `Remarks: ${next}` : "Remarks cleared");
  };

  if (rows.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        No rows match the current filters.
      </div>
    );
  }

  const renderStatusCell = (r: Row, status: StatusOption) => (
    <Select
      value={status}
      disabled={busyId === r.id}
      onValueChange={(val) => updateStatus(r, val as StatusOption)}
    >
      <SelectTrigger
        className={cn(
          "h-8 w-full border px-2 text-xs font-semibold",
          statusTone(status),
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUS_OPTIONS.map((s) => (
          <SelectItem key={s} value={s} className="text-xs">
            {s}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  const renderRemarksCell = (r: Row) => {
    const cur = String(r.values?.remarks ?? "") as RemarksOption;
    const opts = remarksOptions && remarksOptions.length > 0 ? remarksOptions : REMARKS_FALLBACK;
    // Ensure legacy values not in the list still render in the trigger
    const showLegacy = cur && !opts.includes(cur);
    return (
      <Select
        value={cur ? cur : REMARKS_NONE}
        disabled={busyId === r.id}
        onValueChange={(val) =>
          updateRemarks(r, val === REMARKS_NONE ? "" : (val as RemarksOption))
        }
      >
        <SelectTrigger className="h-8 w-full px-2 text-xs">
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={REMARKS_NONE} className="text-xs text-muted-foreground">
            —
          </SelectItem>
          {showLegacy && (
            <SelectItem key={`__legacy_${cur}`} value={cur} className="text-xs text-muted-foreground">
              {cur} (legacy)
            </SelectItem>
          )}
          {opts.map((s) => (
            <SelectItem key={s} value={s} className="text-xs">
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  };

  return (
    <>
      {/* Desktop / tablet */}
      <div className="hidden overflow-x-auto md:block">
        <table className="erp-tbl">
          <thead>
            <tr>
              <th style={{ width: 40 }}>#</th>
              <th style={{ width: 110 }}>Date</th>
              <th style={{ width: 110 }}>Category</th>
              <th style={{ width: 90 }}>Process</th>
              <th>Colour</th>
              <th style={{ width: 110 }} className="text-right">Qty (Kettu)</th>
              <th style={{ width: 130 }}>Person</th>
              <th style={{ width: 170 }}>Status</th>
              <th style={{ width: 130 }}>Remarks</th>
              <th style={{ width: 44 }} />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const v = r.values ?? {};
              const status = deriveStatus(v);
              return (
                <tr key={r.id}>
                  <td className="text-muted-foreground">{i + 1}</td>
                  <td>{fmtDate(v.date)}</td>
                  <td className="capitalize">{String(v.main_category ?? "—")}</td>
                  <td>{String(v.process ?? "—")}</td>
                  <td className="truncate">{v.colour ? String(v.colour) : "—"}</td>
                  <td className="text-right tabular-nums">
                    {v.qty != null && v.qty !== "" ? String(v.qty) : "—"}
                  </td>
                  <td>{v.person ? String(v.person) : <span className="text-muted-foreground">—</span>}</td>
                  <td>{renderStatusCell(r, status)}</td>
                  <td>{renderRemarksCell(r)}</td>
                  <td className="text-right">
                    {canEdit && (
                      <DropdownMenu>
                        <DropdownMenuTrigger className="rounded p-1 hover:bg-muted">
                          <MoreHorizontal className="h-4 w-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onEdit(r.id, v)}>
                            <Pencil className="mr-2 h-4 w-4" /> Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onDelete(r.id)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" /> Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <div className="block space-y-2 p-2 md:hidden">
        {rows.map((r) => {
          const v = r.values ?? {};
          const status = deriveStatus(v);
          return (
            <div
              key={r.id}
              className="rounded-xl border border-border bg-card p-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    {fmtDate(v.date)} · {String(v.main_category ?? "—")}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold">
                    {v.colour ? String(v.colour) : "—"}
                  </div>
                </div>
                {canEdit && (
                  <DropdownMenu>
                    <DropdownMenuTrigger className="rounded p-1 hover:bg-muted">
                      <MoreHorizontal className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => onEdit(r.id, v)}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => onDelete(r.id)}
                        className="text-destructive focus:text-destructive"
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                <div>
                  <div className="text-muted-foreground">Qty</div>
                  <div className="tabular-nums font-semibold">{v.qty != null ? String(v.qty) : "—"}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Process</div>
                  <div className="font-semibold">{String(v.process ?? "—")}</div>
                </div>
                <div>
                  <div className="text-muted-foreground">Person</div>
                  <div className="font-semibold">{v.person ? String(v.person) : "—"}</div>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {renderStatusCell(r, status)}
                {renderRemarksCell(r)}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
