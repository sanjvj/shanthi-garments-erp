import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm-provider";
import { z } from "zod";
import { validateWidgetConfig, WidgetTypeSchema } from "@/lib/widget-config";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, Eye, EyeOff, Layers, Database, BarChart3, ListChecks, Type, LayoutGrid } from "lucide-react";

function widgetErrMessage(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Invalid widget config";
  return e instanceof Error ? e.message : String(e);
}

export const Route = createFileRoute("/app/admin/schema")({
  component: SchemaEditor,
});

type Module = { id: string; slug: string; name: string; icon: string | null; color: string | null; sort_order: number; hidden: boolean };
type TableDef = { id: string; module_id: string; name: string; sort_order: number };
type Column = { id: string; table_id: string; key: string; label: string; data_type: string; unit: string | null; formula: string | null; options_list_id: string | null; sort_order: number; role_badge: string | null; hidden: boolean };
type Kpi = { id: string; module_id: string; label: string; formula: string; unit: string | null; color: string | null; sort_order: number };
type OptionList = { id: string; name: string };
type OptionValue = { id: string; list_id: string; value: string; sort_order: number };

const DATA_TYPES = ["text", "number", "date", "select", "checkbox", "formula"];

type TabKey = "columns" | "kpis" | "widgets" | "options" | "uitext";

const TABS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: "columns", label: "Columns", icon: Database },
  { key: "kpis", label: "KPIs", icon: BarChart3 },
  { key: "widgets", label: "Widgets", icon: LayoutGrid },
  { key: "options", label: "Option Lists", icon: ListChecks },
  { key: "uitext", label: "UI Text", icon: Type },
];

function SchemaEditor() {
  const { role, loading } = useAuth();
  const qc = useQueryClient();
  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("columns");

  const modulesQ = useQuery({
    queryKey: ["all_modules"],
    queryFn: async () => {
      const { data, error } = await supabase.from("modules").select("*").order("sort_order");
      if (error) throw error;
      return (data ?? []) as Module[];
    },
  });

  const tablesQ = useQuery({
    queryKey: ["all_tables", activeModuleId],
    queryFn: async () => {
      if (!activeModuleId) return [];
      const { data, error } = await supabase.from("module_tables").select("*").eq("module_id", activeModuleId).order("sort_order");
      if (error) throw error;
      return (data ?? []) as TableDef[];
    },
    enabled: !!activeModuleId,
  });

  const modules = modulesQ.data ?? [];
  const tables = tablesQ.data ?? [];

  useEffect(() => {
    if (!activeModuleId && modules.length > 0) setActiveModuleId(modules[0].id);
  }, [modules, activeModuleId]);

  useEffect(() => {
    if (tables.length > 0 && !tables.find((t) => t.id === activeTableId)) {
      setActiveTableId(tables[0].id);
    } else if (tables.length === 0) {
      setActiveTableId(null);
    }
  }, [tables, activeTableId]);

  if (loading || !role) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Checking permissions…
      </div>
    );
  }
  if (role !== "admin") return <Navigate to="/app" />;

  const inval = () => qc.invalidateQueries();
  const activeModule = modules.find((m) => m.id === activeModuleId) ?? null;

  return (
    <div className="space-y-4">
      <div className="erp-section-title">
        <h1>⚙ Schema Editor</h1>
        <span className="text-[11px] text-muted-foreground">
          Configure modules, tables, columns, KPIs, widgets, option lists and UI text.
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px,1fr]">
        <aside className="rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Layers className="h-4 w-4 text-muted-foreground" /> Modules
            </div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
              {modules.length}
            </span>
          </div>
          <ul className="max-h-[calc(100vh-280px)] overflow-y-auto p-2">
            {modules.map((m) => {
              const isActive = activeModuleId === m.id;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => { setActiveModuleId(m.id); setActiveTableId(null); }}
                    className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                      isActive
                        ? "bg-primary/10 text-foreground shadow-sm ring-1 ring-primary/20"
                        : "text-muted-foreground hover:bg-accent hover:text-foreground"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-base"
                      style={{ background: `${m.color ?? "#0E9490"}1f`, color: m.color ?? "#0E9490" }}
                    >
                      {m.icon ?? "📄"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{m.name}</span>
                      <span className="block truncate font-mono text-[10px] text-muted-foreground/70">/{m.slug}</span>
                    </span>
                    {m.hidden && <EyeOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-border p-2">
            <AddModuleCard onAdded={inval} nextOrder={(modules.at(-1)?.sort_order ?? 0) + 1} />
          </div>
        </aside>

        {activeModule ? (
          <section className="space-y-4">
            <ModuleDetailHeader module={activeModule} onChange={inval} />

            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tables</h3>
                <AddTableButton moduleId={activeModule.id} nextOrder={(tables.at(-1)?.sort_order ?? 0) + 1} onAdded={inval} />
              </div>
              {tables.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-xs text-muted-foreground">
                  No tables yet. Add one to start defining columns.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {tables.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveTableId(t.id)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                        activeTableId === t.id
                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                          : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-card">
              <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
                <div className="border-b border-border px-4 pt-3">
                  <TabsList className="h-auto w-full justify-start gap-1 bg-transparent p-0">
                    {TABS.map(({ key, label, icon: Icon }) => (
                      <TabsTrigger
                        key={key}
                        value={key}
                        className="gap-2 rounded-t-md rounded-b-none border-b-2 border-transparent bg-transparent px-3 py-2 text-xs font-medium text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
                      >
                        <Icon className="h-3.5 w-3.5" /> {label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>
                <div className="p-4">
                  <TabsContent value="columns" className="mt-0">
                    {activeTableId
                      ? <ColumnsEditor tableId={activeTableId} onChange={inval} />
                      : <p className="text-sm text-muted-foreground">Select a table above.</p>}
                  </TabsContent>
                  <TabsContent value="kpis" className="mt-0">
                    <KpisEditor moduleId={activeModule.id} onChange={inval} />
                  </TabsContent>
                  <TabsContent value="widgets" className="mt-0">
                    <WidgetsEditor moduleId={activeModule.id} onChange={inval} />
                  </TabsContent>
                  <TabsContent value="options" className="mt-0">
                    <OptionListsEditor onChange={inval} />
                  </TabsContent>
                  <TabsContent value="uitext" className="mt-0">
                    <UiTextEditor onChange={inval} />
                  </TabsContent>
                </div>
              </Tabs>
            </div>
          </section>
        ) : (
          <div className="flex items-center justify-center rounded-xl border border-dashed border-border bg-card p-12 text-sm text-muted-foreground">
            Select a module from the left to begin.
          </div>
        )}
      </div>
    </div>
  );
}

function ModuleDetailHeader({ module, onChange }: { module: Module; onChange: () => void }) {
  const confirm = useConfirm();
  const upd = useMutation({
    mutationFn: async (patch: Partial<Module>) => {
      const { error } = await supabase.from("modules").update(patch).eq("id", module.id);
      if (error) throw error;
    },
    onSuccess: onChange,
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("modules").delete().eq("id", module.id);
      if (error) throw error;
    },
    onSuccess: onChange,
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div
      className="rounded-xl border border-border bg-card p-4 shadow-sm"
      style={{ borderLeft: `4px solid ${module.color ?? "#0E9490"}` }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <input
          key={`icon-${module.id}`}
          className="h-10 w-12 rounded-md border border-input bg-background text-center text-xl"
          defaultValue={module.icon ?? ""}
          onBlur={(e) => upd.mutate({ icon: e.target.value })}
          aria-label="Module icon"
        />
        <input
          key={`name-${module.id}`}
          className="h-10 flex-1 min-w-[180px] rounded-md border border-input bg-background px-3 text-base font-semibold"
          defaultValue={module.name}
          onBlur={(e) => upd.mutate({ name: e.target.value })}
          aria-label="Module name"
        />
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => upd.mutate({ hidden: !module.hidden })}
        >
          {module.hidden ? <><EyeOff className="h-3.5 w-3.5" /> Hidden</> : <><Eye className="h-3.5 w-3.5" /> Visible</>}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={async () => {
            const ok = await confirm({
              title: `Delete module "${module.name}"?`,
              description: "This permanently removes the module and ALL its tables, columns, KPIs, widgets, and data. This cannot be undone.",
              confirmText: "Delete module",
            });
            if (ok) del.mutate();
          }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <label className="flex items-center gap-1.5">
          <span>Slug</span>
          <input
            key={`slug-${module.id}`}
            className="h-7 rounded border border-input bg-background px-2 font-mono text-[11px]"
            defaultValue={module.slug}
            onBlur={(e) => upd.mutate({ slug: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span>Color</span>
          <input
            key={`color-${module.id}`}
            type="color"
            className="h-7 w-10 rounded border border-input"
            defaultValue={module.color ?? "#0E9490"}
            onBlur={(e) => upd.mutate({ color: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span>Order</span>
          <input
            key={`order-${module.id}`}
            type="number"
            className="h-7 w-16 rounded border border-input bg-background px-2 text-center"
            defaultValue={module.sort_order}
            onBlur={(e) => upd.mutate({ sort_order: parseInt(e.target.value) || 0 })}
          />
        </label>
      </div>
    </div>
  );
}

function AddModuleCard({ onAdded, nextOrder }: { onAdded: () => void; nextOrder: number }) {
  const m = useMutation({
    mutationFn: async () => {
      const slug = `mod${Date.now()}`;
      const { error } = await supabase.from("modules").insert({ slug, name: "New Module", icon: "📄", color: "#0E9490", sort_order: nextOrder });
      if (error) throw error;
    },
    onSuccess: onAdded,
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <button
      onClick={() => m.mutate()}
      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <Plus className="h-3.5 w-3.5" /> Add module
    </button>
  );
}

function AddTableButton({ moduleId, nextOrder, onAdded }: { moduleId: string; nextOrder: number; onAdded: () => void }) {
  const m = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("module_tables").insert({ module_id: moduleId, name: "New Table", sort_order: nextOrder });
      if (error) throw error;
    },
    onSuccess: onAdded,
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <Button variant="outline" size="sm" className="gap-1.5" onClick={() => m.mutate()}>
      <Plus className="h-3.5 w-3.5" /> Add table
    </Button>
  );
}

function ColumnsEditor({ tableId, onChange }: { tableId: string; onChange: () => void }) {
  const confirm = useConfirm();
  const colsQ = useQuery({
    queryKey: ["cols_admin", tableId],
    queryFn: async () => {
      const { data, error } = await supabase.from("columns").select("*").eq("table_id", tableId).order("sort_order");
      if (error) throw error;
      return (data ?? []) as Column[];
    },
  });
  const listsQ = useQuery({
    queryKey: ["lists_admin"],
    queryFn: async () => {
      const { data, error } = await supabase.from("option_lists").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as OptionList[];
    },
  });
  const upd = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Column> }) => {
      const { error } = await supabase.from("columns").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { colsQ.refetch(); onChange(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("columns").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { colsQ.refetch(); onChange(); },
  });
  const add = useMutation({
    mutationFn: async () => {
      const next = ((colsQ.data ?? []).at(-1)?.sort_order ?? 0) + 1;
      const { error } = await supabase.from("columns").insert({
        table_id: tableId, key: `col${Date.now()}`, label: "New Column", data_type: "text", sort_order: next,
      });
      if (error) throw error;
    },
    onSuccess: () => { colsQ.refetch(); onChange(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const cols = colsQ.data ?? [];
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-muted text-muted-foreground">
            <tr>
              <th className="p-2 text-left">Label</th><th className="p-2 text-left">Key</th><th className="p-2">Type</th>
              <th className="p-2">Unit</th><th className="p-2">Options</th><th className="p-2">Formula</th>
              <th className="p-2">Role</th><th className="p-2">Order</th><th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {cols.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <td className="p-1"><input className="w-full rounded border border-input bg-background px-2 py-1" defaultValue={c.label} onBlur={(e) => upd.mutate({ id: c.id, patch: { label: e.target.value } })} /></td>
                <td className="p-1"><input className="w-full rounded border border-input bg-background px-2 py-1 font-mono text-[10px]" defaultValue={c.key} onBlur={(e) => upd.mutate({ id: c.id, patch: { key: e.target.value } })} /></td>
                <td className="p-1">
                  <select className="w-full rounded border border-input bg-background px-2 py-1" defaultValue={c.data_type} onChange={(e) => upd.mutate({ id: c.id, patch: { data_type: e.target.value } })}>
                    {DATA_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </td>
                <td className="p-1"><input className="w-16 rounded border border-input bg-background px-2 py-1" defaultValue={c.unit ?? ""} onBlur={(e) => upd.mutate({ id: c.id, patch: { unit: e.target.value || null } })} /></td>
                <td className="p-1">
                  <select className="w-full rounded border border-input bg-background px-2 py-1" defaultValue={c.options_list_id ?? ""} onChange={(e) => upd.mutate({ id: c.id, patch: { options_list_id: e.target.value || null } })}>
                    <option value="">—</option>
                    {(listsQ.data ?? []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </td>
                <td className="p-1"><input className="w-40 rounded border border-input bg-background px-2 py-1 font-mono text-[10px]" defaultValue={c.formula ?? ""} placeholder="e.g. pcs * rate" onBlur={(e) => upd.mutate({ id: c.id, patch: { formula: e.target.value || null } })} /></td>
                <td className="p-1">
                  <select className="rounded border border-input bg-background px-2 py-1" defaultValue={c.role_badge ?? ""} onChange={(e) => upd.mutate({ id: c.id, patch: { role_badge: e.target.value || null } })}>
                    <option value="">—</option><option value="in">in</option><option value="out">out</option>
                  </select>
                </td>
                <td className="p-1"><input type="number" className="w-14 rounded border border-input bg-background px-2 py-1" defaultValue={c.sort_order} onBlur={(e) => upd.mutate({ id: c.id, patch: { sort_order: parseInt(e.target.value) || 0 } })} /></td>
                <td className="p-1 text-right">
                  <button onClick={async () => {
                      const ok = await confirm({
                        title: `Delete column "${c.label}"?`,
                        description: "This permanently removes the column from this table.",
                        confirmText: "Delete column",
                      });
                      if (ok) del.mutate(c.id);
                    }} className="text-destructive hover:underline">×</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button onClick={() => add.mutate()} className="rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">+ Add column</button>
      <p className="text-[10px] text-muted-foreground">Formulas: <code>pcs * rate</code>, <code>SUM(in_qty)</code>, <code>AVG(weak_pct)</code>, <code>COUNT()</code>, <code>RUNNING_BALANCE(in_qty, out_qty)</code>.</p>
    </div>
  );
}

function KpisEditor({ moduleId, onChange }: { moduleId: string; onChange: () => void }) {
  const confirm = useConfirm();
  const q = useQuery({
    queryKey: ["kpis_admin", moduleId],
    queryFn: async () => {
      const { data, error } = await supabase.from("kpis").select("*").eq("module_id", moduleId).order("sort_order");
      if (error) throw error;
      return (data ?? []) as Kpi[];
    },
  });
  const upd = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Kpi> }) => {
      const { error } = await supabase.from("kpis").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("kpis").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
  });
  const add = useMutation({
    mutationFn: async () => {
      const next = ((q.data ?? []).at(-1)?.sort_order ?? 0) + 1;
      const { error } = await supabase.from("kpis").insert({ module_id: moduleId, label: "New KPI", formula: "COUNT()", unit: "Rows", color: "#0E9490", sort_order: next });
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const kpis = q.data ?? [];
  return (
    <div className="space-y-2">
      <table className="w-full text-xs">
        <thead className="bg-muted text-muted-foreground"><tr><th className="p-2 text-left">Label</th><th className="p-2">Formula</th><th className="p-2">Unit</th><th className="p-2">Color</th><th className="p-2">Order</th><th></th></tr></thead>
        <tbody>
          {kpis.map((k) => (
            <tr key={k.id} className="border-t border-border">
              <td className="p-1"><input className="w-full rounded border border-input bg-background px-2 py-1" defaultValue={k.label} onBlur={(e) => upd.mutate({ id: k.id, patch: { label: e.target.value } })} /></td>
              <td className="p-1"><input className="w-full rounded border border-input bg-background px-2 py-1 font-mono text-[10px]" defaultValue={k.formula} onBlur={(e) => upd.mutate({ id: k.id, patch: { formula: e.target.value } })} /></td>
              <td className="p-1"><input className="w-16 rounded border border-input bg-background px-2 py-1" defaultValue={k.unit ?? ""} onBlur={(e) => upd.mutate({ id: k.id, patch: { unit: e.target.value || null } })} /></td>
              <td className="p-1"><input type="color" className="h-7 w-10 rounded border border-input" defaultValue={k.color ?? "#0E9490"} onBlur={(e) => upd.mutate({ id: k.id, patch: { color: e.target.value } })} /></td>
              <td className="p-1"><input type="number" className="w-14 rounded border border-input bg-background px-2 py-1" defaultValue={k.sort_order} onBlur={(e) => upd.mutate({ id: k.id, patch: { sort_order: parseInt(e.target.value) || 0 } })} /></td>
              <td className="p-1 text-right"><button onClick={async () => {
                const ok = await confirm({
                  title: `Delete KPI "${k.label}"?`,
                  description: "This permanently removes the KPI from this module.",
                  confirmText: "Delete KPI",
                });
                if (ok) del.mutate(k.id);
              }} className="text-destructive">×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={() => add.mutate()} className="rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">+ Add KPI</button>
    </div>
  );
}

function OptionListsEditor({ onChange }: { onChange: () => void }) {
  const confirm = useConfirm();
  const listsQ = useQuery({
    queryKey: ["lists_admin"],
    queryFn: async () => {
      const { data, error } = await supabase.from("option_lists").select("*").order("name");
      if (error) throw error;
      return (data ?? []) as OptionList[];
    },
  });
  const valsQ = useQuery({
    queryKey: ["all_option_values"],
    queryFn: async () => {
      const { data, error } = await supabase.from("option_values").select("*").order("sort_order");
      if (error) throw error;
      return (data ?? []) as OptionValue[];
    },
  });
  const addList = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("option_lists").insert({ name: `List ${Date.now()}` });
      if (error) throw error;
    },
    onSuccess: () => { listsQ.refetch(); onChange(); },
    onError: (e: Error) => toast.error(e.message),
  });
  const updList = useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from("option_lists").update({ name }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { listsQ.refetch(); onChange(); },
  });
  const delList = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("option_lists").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { listsQ.refetch(); valsQ.refetch(); onChange(); },
  });
  const addVal = useMutation({
    mutationFn: async (list_id: string) => {
      const next = ((valsQ.data ?? []).filter((v) => v.list_id === list_id).at(-1)?.sort_order ?? 0) + 1;
      const { error } = await supabase.from("option_values").insert({ list_id, value: "New option", sort_order: next });
      if (error) throw error;
    },
    onSuccess: () => valsQ.refetch(),
  });
  const updVal = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: string }) => {
      const { error } = await supabase.from("option_values").update({ value }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => valsQ.refetch(),
  });
  const delVal = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("option_values").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => valsQ.refetch(),
  });
  const lists = listsQ.data ?? [];
  return (
    <div className="space-y-3">
      {lists.map((l) => (
        <div key={l.id} className="rounded-md border border-border p-3">
          <div className="mb-2 flex items-center gap-2">
            <input className="flex-1 rounded border border-input bg-background px-2 py-1 text-sm font-medium" defaultValue={l.name} onBlur={(e) => updList.mutate({ id: l.id, name: e.target.value })} />
            <button onClick={() => addVal.mutate(l.id)} className="rounded border border-border px-2 py-1 text-xs hover:bg-accent">+ value</button>
            <button onClick={async () => {
              const ok = await confirm({
                title: `Delete list "${l.name}"?`,
                description: "This permanently removes the list and all of its option values.",
                confirmText: "Delete list",
              });
              if (ok) delList.mutate(l.id);
            }} className="text-xs text-destructive">delete list</button>
          </div>
          <div className="flex flex-wrap gap-1">
            {(valsQ.data ?? []).filter((v) => v.list_id === l.id).map((v) => (
              <div key={v.id} className="flex items-center gap-1 rounded bg-muted px-2 py-1 text-xs">
                <input className="bg-transparent" defaultValue={v.value} onBlur={(e) => updVal.mutate({ id: v.id, value: e.target.value })} />
                <button onClick={() => delVal.mutate(v.id)} className="text-destructive">×</button>
              </div>
            ))}
          </div>
        </div>
      ))}
      <button onClick={() => addList.mutate()} className="rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">+ Add option list</button>
    </div>
  );
}

function UiTextEditor({ onChange }: { onChange: () => void }) {
  const q = useQuery({
    queryKey: ["uitext_admin"],
    queryFn: async () => {
      const { data, error } = await supabase.from("ui_text").select("*").order("key");
      if (error) throw error;
      return data ?? [];
    },
  });
  const upd = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: string }) => {
      const { error } = await supabase.from("ui_text").update({ value, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
  });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("ui_text").insert({ key: `key.${Date.now()}`, value: "New text" });
      if (error) throw error;
    },
    onSuccess: () => q.refetch(),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ui_text").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
  });
  return (
    <div className="space-y-2">
      <table className="w-full text-xs">
        <thead className="bg-muted text-muted-foreground"><tr><th className="p-2 text-left">Key</th><th className="p-2 text-left">Value</th><th></th></tr></thead>
        <tbody>
          {(q.data ?? []).map((t) => (
            <tr key={t.id} className="border-t border-border">
              <td className="p-1"><input className="w-full rounded border border-input bg-background px-2 py-1 font-mono text-[10px]" defaultValue={t.key} disabled /></td>
              <td className="p-1"><input className="w-full rounded border border-input bg-background px-2 py-1" defaultValue={t.value} onBlur={(e) => upd.mutate({ id: t.id, value: e.target.value })} /></td>
              <td className="p-1"><button onClick={() => del.mutate(t.id)} className="text-destructive">×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button onClick={() => add.mutate()} className="rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">+ Add UI text key</button>
    </div>
  );
}

type Widget = {
  id: string; module_id: string; type: string; title: string;
  config: Record<string, unknown>; size: number; sort_order: number; hidden: boolean;
};

const WIDGET_TYPES = ["kpi_group", "bar", "line", "pie", "table"] as const;
const AGGS = ["SUM", "AVG", "COUNT", "MIN", "MAX"] as const;

function defaultConfigFor(type: string): Record<string, unknown> {
  if (type === "kpi_group" || type === "kpi") return { kpi_ids: [] };
  if (type === "bar" || type === "line") return { table_id: "", x_column: "", y_column: "", agg: "SUM" };
  if (type === "pie") return { table_id: "", label_column: "", value_column: "", agg: "SUM" };
  if (type === "table") return { table_id: "", columns: [], limit: 5 };
  return {};
}

function WidgetsEditor({ moduleId, onChange }: { moduleId: string; onChange: () => void }) {
  const confirm = useConfirm();
  const q = useQuery({
    queryKey: ["widgets_admin", moduleId],
    queryFn: async () => {
      const { data, error } = await supabase.from("widgets").select("*").eq("module_id", moduleId).order("sort_order");
      if (error) throw error;
      return ((data ?? []) as unknown) as Widget[];
    },
  });
  const allKpisQ = useQuery({
    queryKey: ["all_kpis_admin"],
    queryFn: async () => {
      const { data, error } = await supabase.from("kpis").select("id, module_id, label").order("label");
      if (error) throw error;
      return (data ?? []) as { id: string; module_id: string; label: string }[];
    },
  });
  const allModulesQ = useQuery({
    queryKey: ["all_modules_compact"],
    queryFn: async () => {
      const { data, error } = await supabase.from("modules").select("id, name");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string }[];
    },
  });
  const allTablesQ = useQuery({
    queryKey: ["all_tables_compact"],
    queryFn: async () => {
      const { data, error } = await supabase.from("module_tables").select("id, module_id, name").order("name");
      if (error) throw error;
      return (data ?? []) as { id: string; module_id: string; name: string }[];
    },
  });
  const allColsQ = useQuery({
    queryKey: ["all_cols_compact"],
    queryFn: async () => {
      const { data, error } = await supabase.from("columns").select("id, table_id, key, label").order("sort_order");
      if (error) throw error;
      return (data ?? []) as { id: string; table_id: string; key: string; label: string }[];
    },
  });

  const upd = useMutation({
    mutationFn: async ({ id, patch, type }: { id: string; patch: Partial<Widget>; type?: string }) => {
      const safePatch: Record<string, unknown> = { ...patch };
      if ("config" in patch && patch.config !== undefined) {
        const t = type ?? (patch.type as string | undefined);
        if (!t) throw new Error("Widget type required to validate config");
        safePatch.config = validateWidgetConfig(t, patch.config);
      }
      if ("type" in patch && patch.type !== undefined) {
        safePatch.type = WidgetTypeSchema.parse(patch.type);
      }
      const { error } = await supabase.from("widgets").update(safePatch as never).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
    onError: (e) => toast.error(widgetErrMessage(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("widgets").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
  });
  const add = useMutation({
    mutationFn: async (type: string) => {
      const t = WidgetTypeSchema.parse(type);
      const next = ((q.data ?? []).at(-1)?.sort_order ?? 0) + 1;
      const config = validateWidgetConfig(t, defaultConfigFor(t));
      const { error } = await supabase.from("widgets").insert({
        module_id: moduleId, type: t, title: "New Widget", config, size: 1, sort_order: next,
      });
      if (error) throw error;
    },
    onSuccess: () => { q.refetch(); onChange(); },
    onError: (e) => toast.error(widgetErrMessage(e)),
  });

  const widgets = q.data ?? [];
  const kpiOptions = allKpisQ.data ?? [];
  const modulesMap = Object.fromEntries((allModulesQ.data ?? []).map((m) => [m.id, m.name]));
  const tables = allTablesQ.data ?? [];
  const cols = allColsQ.data ?? [];

  return (
    <div className="space-y-3">
      {widgets.map((w) => (
        <div key={w.id} className="rounded-md border border-border p-3">
          <div className="flex flex-wrap items-center gap-2">
            <input className="rounded border border-input bg-background px-2 py-1 text-sm font-medium"
              defaultValue={w.title} onBlur={(e) => upd.mutate({ id: w.id, patch: { title: e.target.value } })} />
            <select className="rounded border border-input bg-background px-2 py-1 text-xs"
              value={w.type}
              onChange={(e) => upd.mutate({ id: w.id, type: e.target.value, patch: { type: e.target.value, config: defaultConfigFor(e.target.value) } })}>
              {WIDGET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <label className="text-xs text-muted-foreground">Size
              <select className="ml-1 rounded border border-input bg-background px-2 py-1 text-xs"
                value={w.size} onChange={(e) => upd.mutate({ id: w.id, patch: { size: parseInt(e.target.value) } })}>
                <option value={1}>1</option><option value={2}>2</option><option value={3}>3 (full)</option>
              </select>
            </label>
            <label className="text-xs text-muted-foreground">Order
              <input type="number" className="ml-1 w-14 rounded border border-input bg-background px-2 py-1 text-xs"
                defaultValue={w.sort_order} onBlur={(e) => upd.mutate({ id: w.id, patch: { sort_order: parseInt(e.target.value) || 0 } })} />
            </label>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">
              <input type="checkbox" defaultChecked={w.hidden} onChange={(e) => upd.mutate({ id: w.id, patch: { hidden: e.target.checked } })} />
              Hidden
            </label>
            <button onClick={async () => {
              const ok = await confirm({
                title: "Delete this widget?",
                description: "The widget will be removed from the module dashboard.",
                confirmText: "Delete widget",
              });
              if (ok) del.mutate(w.id);
            }} className="ml-auto text-xs text-destructive hover:underline">delete</button>
          </div>
          <div className="mt-3">
            <WidgetConfigEditor widget={w} kpiOptions={kpiOptions} modulesMap={modulesMap} tables={tables} cols={cols}
              onPatchConfig={(patch) => upd.mutate({ id: w.id, type: w.type, patch: { config: { ...w.config, ...patch } } })} />
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {WIDGET_TYPES.map((t) => (
          <button key={t} onClick={() => add.mutate(t)}
            className="rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">
            + {t}
          </button>
        ))}
      </div>
    </div>
  );
}

function WidgetConfigEditor({
  widget, kpiOptions, modulesMap, tables, cols, onPatchConfig,
}: {
  widget: Widget;
  kpiOptions: { id: string; module_id: string; label: string }[];
  modulesMap: Record<string, string>;
  tables: { id: string; module_id: string; name: string }[];
  cols: { id: string; table_id: string; key: string; label: string }[];
  onPatchConfig: (patch: Record<string, unknown>) => void;
}) {
  const cfg = widget.config ?? {};
  if (widget.type === "kpi_group" || widget.type === "kpi") {
    const selected = new Set((cfg.kpi_ids as string[]) ?? []);
    return (
      <div className="max-h-40 overflow-auto rounded border border-border p-2">
        {kpiOptions.length === 0 && <p className="text-xs text-muted-foreground">No KPIs defined yet. Create some in the KPIs tab first.</p>}
        {kpiOptions.map((k) => (
          <label key={k.id} className="flex items-center gap-2 py-0.5 text-xs">
            <input type="checkbox" checked={selected.has(k.id)}
              onChange={(e) => {
                const next = new Set(selected);
                if (e.target.checked) next.add(k.id); else next.delete(k.id);
                onPatchConfig({ kpi_ids: [...next] });
              }} />
            <span>{k.label}</span>
            <span className="text-muted-foreground">({modulesMap[k.module_id] ?? "?"})</span>
          </label>
        ))}
      </div>
    );
  }
  if (widget.type === "bar" || widget.type === "line" || widget.type === "pie") {
    const tableId = (cfg.table_id as string) ?? "";
    const tableCols = cols.filter((c) => c.table_id === tableId);
    const isPie = widget.type === "pie";
    const xField = isPie ? "label_column" : "x_column";
    const yField = isPie ? "value_column" : "y_column";
    return (
      <div className="grid grid-cols-2 gap-2 text-xs">
        <label>Source table
          <select className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
            value={tableId} onChange={(e) => onPatchConfig({ table_id: e.target.value })}>
            <option value="">—</option>
            {tables.map((t) => <option key={t.id} value={t.id}>{t.name} ({modulesMap[t.module_id]})</option>)}
          </select>
        </label>
        <label>{isPie ? "Label column" : "X column"}
          <select className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
            value={(cfg[xField] as string) ?? ""} onChange={(e) => onPatchConfig({ [xField]: e.target.value })}>
            <option value="">—</option>
            {tableCols.map((c) => <option key={c.id} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        <label>{isPie ? "Value column" : "Y column"}
          <select className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
            value={(cfg[yField] as string) ?? ""} onChange={(e) => onPatchConfig({ [yField]: e.target.value })}>
            <option value="">—</option>
            {tableCols.map((c) => <option key={c.id} value={c.key}>{c.label}</option>)}
          </select>
        </label>
        <label>Aggregate
          <select className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
            value={(cfg.agg as string) ?? "SUM"} onChange={(e) => onPatchConfig({ agg: e.target.value })}>
            {AGGS.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        <label>Limit (optional)
          <input type="number" className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
            defaultValue={(cfg.limit as number) ?? ""} onBlur={(e) => onPatchConfig({ limit: e.target.value === "" ? undefined : parseInt(e.target.value) })} />
        </label>
      </div>
    );
  }
  if (widget.type === "table") {
    const tableId = (cfg.table_id as string) ?? "";
    const tableCols = cols.filter((c) => c.table_id === tableId);
    const selected = new Set((cfg.columns as string[]) ?? []);
    return (
      <div className="space-y-2 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <label>Source table
            <select className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
              value={tableId} onChange={(e) => onPatchConfig({ table_id: e.target.value, columns: [] })}>
              <option value="">—</option>
              {tables.map((t) => <option key={t.id} value={t.id}>{t.name} ({modulesMap[t.module_id]})</option>)}
            </select>
          </label>
          <label>Row limit
            <input type="number" className="mt-0.5 w-full rounded border border-input bg-background px-2 py-1"
              defaultValue={(cfg.limit as number) ?? 5} onBlur={(e) => onPatchConfig({ limit: parseInt(e.target.value) || 5 })} />
          </label>
        </div>
        <div className="rounded border border-border p-2">
          <div className="mb-1 text-muted-foreground">Columns to show</div>
          {tableCols.length === 0 && <p className="text-muted-foreground">Pick a table first.</p>}
          {tableCols.map((c) => (
            <label key={c.id} className="mr-3 inline-flex items-center gap-1">
              <input type="checkbox" checked={selected.has(c.key)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(c.key); else next.delete(c.key);
                  onPatchConfig({ columns: [...next] });
                }} />
              {c.label}
            </label>
          ))}
        </div>
      </div>
    );
  }
  return null;
}
