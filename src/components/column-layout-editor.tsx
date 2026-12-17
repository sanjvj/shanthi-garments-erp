import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { saveColumnLayout } from "@/lib/columns.functions";
import { FieldLayoutRow, type FieldItem } from "@/components/field-layout-row";

type ColRow = {
  id: string;
  key: string;
  label: string;
  data_type: string;
  hidden: boolean;
  sort_order: number;
  form_col_span: number | null;
};

export function ColumnLayoutEditor({
  tableId,
  onClose,
}: {
  tableId: string;
  onClose?: () => void;
}) {
  const qc = useQueryClient();
  const save = useServerFn(saveColumnLayout);

  const { data: cols = [], isLoading } = useQuery({
    queryKey: ["columns-layout", tableId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("columns")
        .select("id, key, label, data_type, hidden, sort_order, form_col_span")
        .eq("table_id", tableId)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as ColRow[];
    },
  });

  const initialItems = useMemo<FieldItem[]>(
    () =>
      cols
        .filter((c) => !c.hidden)
        .map((c) => ({
          id: c.id,
          key: c.key,
          label: c.label,
          data_type: c.data_type,
          span: ((c.form_col_span ?? 1) as 1 | 2 | 3),
        })),
    [cols],
  );

  const [items, setItems] = useState<FieldItem[]>([]);
  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const move = (idx: number, dir: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  };

  const setSpan = (id: string, span: 1 | 2 | 3) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, span } : it)));
  };

  const mut = useMutation({
    mutationFn: async () => {
      const payload = {
        tableId,
        items: items.map((it, i) => ({
          id: it.id,
          sort_order: (i + 1) * 10,
          form_col_span: it.span,
        })),
      };
      return save({ data: payload });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["columns"] });
      await qc.invalidateQueries({ queryKey: ["columns-layout", tableId] });
      toast.success("Layout saved");
      onClose?.();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <div className="p-4 text-sm text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-3">
      <div className="rounded-md border border-border bg-muted/30 p-2 text-[11px] text-muted-foreground">
        Reorder fields with the arrows, set each field's width (1, 2, or 3 columns of the
        3-column grid), then save. For drag-and-drop, open <span className="font-semibold">Form Layout Manager</span> in the Admin menu.
      </div>

      <div className="space-y-1.5">
        {items.map((it, idx) => (
          <FieldLayoutRow
            key={it.id}
            item={it}
            index={idx}
            total={items.length}
            onMove={move}
            onSpan={setSpan}
          />
        ))}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        {onClose && (
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        )}
        <Button
          type="button"
          onClick={() => mut.mutate()}
          disabled={mut.isPending}
          className="bg-[#0f1b3d] hover:bg-[#1e3a5f]"
        >
          {mut.isPending ? "Saving…" : "Save layout"}
        </Button>
      </div>
    </div>
  );
}
