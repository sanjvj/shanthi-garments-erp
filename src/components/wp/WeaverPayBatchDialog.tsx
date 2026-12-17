import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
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
import { RowFormDialog, type FormColumn } from "@/components/row-form-dialog";
import type { Row } from "@/lib/formula";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tableName: string;
  tableId?: string;
  columns: FormColumn[];
  optsByList: Record<string, string[]>;
  pfRows?: Row[];
  wpRows?: Row[];
  invRows?: Row[];
  pakkalRows?: Row[];
  extraBillOptions?: string[];
  saving?: boolean;
  onBatchSubmit: (rows: Row[]) => Promise<void> | void;
};

type Entry = { id: string; values: Row };

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function todayIst() {
  return new Date().toISOString().slice(0, 10);
}

export function WeaverPayBatchDialog({
  open,
  onOpenChange,
  tableName,
  tableId,
  columns,
  optsByList,
  pfRows = [],
  wpRows = [],
  invRows = [],
  pakkalRows = [],
  extraBillOptions = [],
  saving,
  onBatchSubmit,
}: Props) {
  const [globalDate, setGlobalDate] = useState<string>(todayIst());
  const [entries, setEntries] = useState<Entry[]>([{ id: uid(), values: {} as Row }]);

  useEffect(() => {
    if (open) {
      setGlobalDate(todayIst());
      setEntries([{ id: uid(), values: {} as Row }]);
    }
  }, [open]);

  const siblingWpRowsFor = useCallback(
    (idx: number): Row[] => {
      const siblings = entries
        .filter((_, i) => i !== idx)
        .map((e) => e.values)
        .filter((v) => v && Object.keys(v).length > 0);
      return [...wpRows, ...(siblings as Row[])];
    },
    [entries, wpRows],
  );

  const updateValues = useCallback((idx: number, values: Row) => {
    setEntries((prev) => {
      const cur = prev[idx];
      if (!cur) return prev;
      if (cur.values === values) return prev;
      const next = prev.slice();
      next[idx] = { ...cur, values };
      return next;
    });
  }, []);

  const addEntry = useCallback(() => {
    setEntries((prev) => [...prev, { id: uid(), values: {} as Row }]);
  }, []);

  const removeEntry = useCallback((idx: number) => {
    setEntries((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }, []);

  const handleSubmit = async () => {
    if (!globalDate) {
      toast.error("Please pick a Date for this batch.");
      return;
    }
    const filled = entries.filter((e) => e.values && Object.keys(e.values).length > 0);
    if (filled.length === 0) {
      toast.error("Add at least one entry before saving.");
      return;
    }
    const stamped: Row[] = filled.map((e) => ({ ...(e.values as Row), date: globalDate }));
    await onBatchSubmit(stamped);
  };

  const filledCount = entries.filter((e) => e.values && Object.keys(e.values).length > 0).length;
  const submitDisabled = saving || !globalDate || filledCount === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl lg:max-w-3xl xl:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Add new entries</DialogTitle>
          <DialogDescription>
            Add one or more rows to <span className="font-medium text-foreground">{tableName}</span>. All rows
            will share the same date.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-input bg-muted/30 p-3">
          <Label htmlFor="wp-batch-date" className="text-[11px] uppercase tracking-wider text-muted-foreground">
            Date (applies to every entry)
          </Label>
          <Input
            id="wp-batch-date"
            type="date"
            value={globalDate}
            onChange={(e) => setGlobalDate(e.target.value)}
            className="mt-1 h-9 max-w-xs"
            disabled={saving}
          />
        </div>

        <div className="space-y-4">
          {entries.map((entry, idx) => (
            <div key={entry.id} className="rounded-lg border border-border bg-card p-3 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Entry {idx + 1}
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={saving || entries.length <= 1}
                  onClick={() => removeEntry(idx)}
                  className="h-7 w-7 text-muted-foreground hover:text-rose-600"
                  title="Remove this entry"
                  aria-label={`Remove entry ${idx + 1}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>

              <RowFormDialog
                embedded
                hideDateField
                open
                onOpenChange={() => {}}
                mode="add"
                tableName={tableName}
                tableId={tableId}
                moduleSlug="wp"
                columns={columns}
                initial={entry.values}
                optsByList={optsByList}
                pfRows={pfRows}
                wpRows={siblingWpRowsFor(idx)}
                invRows={invRows}
                pakkalRows={pakkalRows}
                extraBillOptions={extraBillOptions}
                onSubmit={() => {}}
                saving={saving}
                onValuesChange={(v) => updateValues(idx, v)}
              />
            </div>
          ))}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addEntry}
          disabled={saving}
          className="w-full gap-1"
        >
          <Plus className="h-4 w-4" /> Add Entry
        </Button>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={submitDisabled}
            className="bg-[#0f1b3d] hover:bg-[#1e3a5f] text-white"
          >
            {saving ? "Saving…" : `Add ${filledCount || ""} entr${filledCount === 1 ? "y" : "ies"}`.trim()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
