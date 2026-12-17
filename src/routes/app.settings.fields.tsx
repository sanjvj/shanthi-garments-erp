import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Navigate, ClientOnly } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Layout, Save, RotateCcw } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { saveColumnLayout } from "@/lib/columns.functions";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SortableFieldList } from "@/components/sortable-field-list";
import type { FieldItem } from "@/components/field-layout-row";

export const Route = createFileRoute("/app/settings/fields")({
  component: FormLayoutManagerPage,
});

type Module = { id: string; slug: string; name: string };
type ModuleTable = { id: string; module_id: string; name: string; sort_order: number };
type Column = {
  id: string;
  key: string;
  label: string;
  data_type: string;
  hidden: boolean;
  sort_order: number;
  form_col_span: number | null;
};

function FormLayoutManagerPage() {
  const { role, loading } = useAuth();
  const qc = useQueryClient();
  const save = useServerFn(saveColumnLayout);

  const [moduleId, setModuleId] = useState<string | null>(null);
  const [tableId, setTableId] = useState<string | null>(null);
  const [items, setItems] = useState<FieldItem[]>([]);

  const modulesQ = useQuery({
    queryKey: ["modules", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modules")
        .select("id, slug, name")
        .eq("hidden", false)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as Module[];
    },
  });

  const tablesQ = useQuery({
    queryKey: ["module_tables", moduleId],
    enabled: !!moduleId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("module_tables")
        .select("id, module_id, name, sort_order")
        .eq("module_id", moduleId!)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as ModuleTable[];
    },
  });

  const columnsQ = useQuery({
    queryKey: ["columns-layout", tableId],
    enabled: !!tableId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("columns")
        .select("id, key, label, data_type, hidden, sort_order, form_col_span")
        .eq("table_id", tableId!)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as Column[];
    },
  });

  // Auto-pick first module / table
  useEffect(() => {
    if (!moduleId && modulesQ.data?.[0]) setModuleId(modulesQ.data[0].id);
  }, [modulesQ.data, moduleId]);
  useEffect(() => {
    if (tablesQ.data && tablesQ.data.length > 0) {
      if (!tableId || !tablesQ.data.some((t) => t.id === tableId)) {
        setTableId(tablesQ.data[0].id);
      }
    } else if (tablesQ.data && tablesQ.data.length === 0) {
      setTableId(null);
    }
  }, [tablesQ.data, tableId]);

  const initialItems = useMemo<FieldItem[]>(
    () =>
      (columnsQ.data ?? [])
        .filter((c) => !c.hidden)
        .map((c) => ({
          id: c.id,
          key: c.key,
          label: c.label,
          data_type: c.data_type,
          span: ((c.form_col_span ?? 1) as 1 | 2 | 3),
        })),
    [columnsQ.data],
  );

  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);

  const isDirty = useMemo(() => {
    if (items.length !== initialItems.length) return true;
    return items.some((it, i) => {
      const o = initialItems[i];
      return !o || o.id !== it.id || o.span !== it.span;
    });
  }, [items, initialItems]);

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
      if (!tableId) throw new Error("No table selected");
      return save({
        data: {
          tableId,
          items: items.map((it, i) => ({
            id: it.id,
            sort_order: (i + 1) * 10,
            form_col_span: it.span,
          })),
        },
      });
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["columns"] });
      await qc.invalidateQueries({ queryKey: ["columns-layout", tableId] });
      toast.success("Layout saved");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (loading) return null;
  if (role !== "admin") return <Navigate to="/app" />;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-[#0f1b3d] to-[#1e3a5f] text-white">
          <Layout className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">Form Layout Manager</h1>
          <p className="text-sm text-muted-foreground">
            Reorder fields and set their width on the Add Entry dialog. Drag on desktop, use arrows on mobile.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Module
          </label>
          <Select value={moduleId ?? ""} onValueChange={(v) => setModuleId(v)}>
            <SelectTrigger><SelectValue placeholder="Select module" /></SelectTrigger>
            <SelectContent>
              {(modulesQ.data ?? []).map((m) => (
                <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Table
          </label>
          <Select
            value={tableId ?? ""}
            onValueChange={(v) => setTableId(v)}
            disabled={!tablesQ.data?.length}
          >
            <SelectTrigger>
              <SelectValue placeholder={tablesQ.data?.length ? "Select table" : "No tables"} />
            </SelectTrigger>
            <SelectContent>
              {(tablesQ.data ?? []).map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card p-4">
        {columnsQ.isLoading ? (
          <div className="text-sm text-muted-foreground">Loading fields…</div>
        ) : items.length === 0 ? (
          <div className="text-sm text-muted-foreground">No visible fields for this table.</div>
        ) : (
          <ClientOnly fallback={<div className="text-sm text-muted-foreground">Loading editor…</div>}>
            <SortableFieldList
              items={items}
              setItems={setItems}
              onSpan={setSpan}
              onMove={move}
            />
          </ClientOnly>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="text-xs text-muted-foreground">
          {isDirty ? (
            <span className="font-medium text-foreground">Unsaved changes</span>
          ) : (
            "No changes"
          )}
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setItems(initialItems)}
            disabled={!isDirty || mut.isPending}
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
          </Button>
          <Button
            type="button"
            onClick={() => mut.mutate()}
            disabled={!isDirty || mut.isPending}
            className="bg-[#0f1b3d] hover:bg-[#1e3a5f]"
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            {mut.isPending ? "Saving…" : "Save layout"}
          </Button>
        </div>
      </div>
    </div>
  );
}
