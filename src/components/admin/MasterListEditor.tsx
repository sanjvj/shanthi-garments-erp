import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Trash2, Check, X, Pencil, ArchiveRestore, Archive } from "lucide-react";

type OptionValue = {
  id: string;
  list_id: string;
  value: string;
  sort_order: number;
  is_active: boolean;
};

export function MasterListEditor({
  listId,
  title,
  description,
}: {
  listId: string;
  title: string;
  description?: string;
}) {
  const qc = useQueryClient();
  const [newValue, setNewValue] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["option_values_admin", listId] });
    qc.invalidateQueries({ queryKey: ["option_values"] });
  };

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["option_values_admin", listId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("option_values")
        .select("id, list_id, value, sort_order, is_active")
        .eq("list_id", listId)
        .order("sort_order");
      if (error) throw error;
      return (data ?? []) as OptionValue[];
    },
  });

  const addMut = useMutation({
    mutationFn: async (value: string) => {
      const nextOrder = (rows[rows.length - 1]?.sort_order ?? -1) + 1;
      const { error } = await supabase
        .from("option_values")
        .insert({ list_id: listId, value, sort_order: nextOrder, is_active: true });
      if (error) throw error;
    },
    onSuccess: () => {
      setNewValue("");
      invalidate();
      toast.success("Added");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const renameMut = useMutation({
    mutationFn: async ({ id, value }: { id: string; value: string }) => {
      const { error } = await supabase.from("option_values").update({ value }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      setEditingId(null);
      invalidate();
      toast.success("Renamed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const setActiveMut = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("option_values")
        .update({ is_active })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      invalidate();
      toast.success(v.is_active ? "Restored" : "Archived");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("option_values").delete().eq("id", id);
      if (error) {
        // FK / reference failure → fall back to archive
        const { error: archErr } = await supabase
          .from("option_values")
          .update({ is_active: false })
          .eq("id", id);
        if (archErr) throw archErr;
        return { archived: true as const };
      }
      return { archived: false as const };
    },
    onSuccess: (res) => {
      invalidate();
      if (res.archived) {
        toast.info("Archived — still referenced by existing entries");
      } else {
        toast.success("Deleted");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startEdit = (r: OptionValue) => {
    setEditingId(r.id);
    setEditingValue(r.value);
  };

  const commitEdit = () => {
    if (!editingId) return;
    const trimmed = editingValue.trim();
    if (!trimmed) return toast.error("Name cannot be empty");
    renameMut.mutate({ id: editingId, value: trimmed });
  };

  const handleAdd = () => {
    const trimmed = newValue.trim();
    if (!trimmed) return toast.error("Enter a name");
    addMut.mutate(trimmed);
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-card shadow-sm">
      <div className="border-b border-border/60 px-5 py-4">
        <h2 className="font-display text-lg font-semibold tracking-tight">{title}</h2>
        {description && (
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        )}
      </div>

      <div className="flex items-center gap-2 px-5 py-4">
        <Input
          value={newValue}
          onChange={(e) => setNewValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={`Add new ${title.toLowerCase().replace(/s$/, "")}…`}
          aria-label={`New ${title} name`}
          className="h-9"
        />
        <Button onClick={handleAdd} disabled={addMut.isPending} size="sm" className="gap-1" aria-label={`Add ${title}`}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add
        </Button>
      </div>

      <div className="max-h-[28rem] overflow-y-auto px-2 pb-3" role="region" aria-label={`${title} list`}>
        {isLoading ? (
          <div className="px-3 py-6 text-sm text-muted-foreground">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="px-3 py-6 text-sm text-muted-foreground">No entries yet.</div>
        ) : (
          <ul className="space-y-1">
            {rows.map((r) => {
              const isEditing = editingId === r.id;
              return (
                <li
                  key={r.id}
                  className={`group flex items-center gap-2 rounded-lg border border-transparent px-3 py-2 transition-colors hover:bg-muted/40 ${
                    !r.is_active ? "opacity-60" : ""
                  }`}
                >
                  {isEditing ? (
                    <>
                      <Input
                        autoFocus
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitEdit();
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        aria-label={`Rename ${r.value}`}
                        className="h-8 flex-1"
                      />
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={commitEdit} aria-label="Save changes">
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel editing"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 truncate text-sm font-medium">{r.value}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          r.is_active
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {r.is_active ? "Active" : "Archived"}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 opacity-100 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 md:opacity-0"
                        onClick={() => startEdit(r)}
                        title="Rename"
                        aria-label={`Rename ${r.value}`}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 opacity-100 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 md:opacity-0"
                        onClick={() =>
                          setActiveMut.mutate({ id: r.id, is_active: !r.is_active })
                        }
                        title={r.is_active ? "Archive" : "Restore"}
                        aria-label={`${r.is_active ? "Archive" : "Restore"} ${r.value}`}
                      >
                        {r.is_active ? (
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive opacity-100 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100 md:opacity-0"
                        onClick={() => deleteMut.mutate(r.id)}
                        title="Delete"
                        aria-label={`Delete ${r.value}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
