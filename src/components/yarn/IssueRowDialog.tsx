import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MILLS_LIST_ID = "2aa8a486-6ff5-4776-aa95-ed1ecb807403";

export function IssueRowDialog({
  open,
  onOpenChange,
  rowSummary,
  saving,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  rowSummary?: string;
  saving?: boolean;
  onConfirm: (millId: string) => void;
}) {
  const [millId, setMillId] = useState("");

  const { data: mills = [] } = useQuery({
    queryKey: ["option_values", MILLS_LIST_ID],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("option_values")
        .select("value")
        .eq("list_id", MILLS_LIST_ID)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []).map((d) => d.value as string);
    },
  });

  useEffect(() => {
    if (open) setMillId("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Issue to Boiling & Dyeing</DialogTitle>
          <DialogDescription>
            {rowSummary ? `Row: ${rowSummary}` : "Select the destination mill."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Destination Mill
          </label>
          <select
            value={millId}
            onChange={(e) => setMillId(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#3b6fa0]/40"
            autoFocus
          >
            <option value="">— Select a mill —</option>
            {mills.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <DialogFooter>
          <button
            onClick={() => onOpenChange(false)}
            className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={() => millId && onConfirm(millId)}
            disabled={!millId || saving}
            className="rounded-md bg-[#0f1b3d] px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#1e3a5f] disabled:opacity-50"
          >
            {saving ? "Issuing…" : "Issue"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
