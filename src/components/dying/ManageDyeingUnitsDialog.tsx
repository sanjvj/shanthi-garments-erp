import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/confirm-provider";

export type DyeingUnit = { id: string; name: string };

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  units: DyeingUnit[];
  onChanged: () => void;
};

export function ManageDyeingUnitsDialog({ open, onOpenChange, units, onChanged }: Props) {
  const confirm = useConfirm();
  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) return toast.error("Enter a name");
    if (units.some((u) => u.name.toLowerCase() === name.toLowerCase()))
      return toast.error("That unit already exists");
    setAdding(true);
    const { error } = await supabase.from("dyeing_units").insert({ name } as never);
    setAdding(false);
    if (error) return toast.error(error.message);
    setNewName("");
    toast.success("Unit added");
    onChanged();
  };

  const startEdit = (u: DyeingUnit) => {
    setEditingId(u.id);
    setEditingName(u.name);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingName("");
  };

  const saveEdit = async (u: DyeingUnit) => {
    const name = editingName.trim();
    if (!name) return toast.error("Name cannot be empty");
    if (name === u.name) return cancelEdit();
    if (units.some((x) => x.id !== u.id && x.name.toLowerCase() === name.toLowerCase()))
      return toast.error("Another unit already uses that name");
    setBusyId(u.id);
    const { error } = await supabase
      .from("dyeing_units")
      .update({ name } as never)
      .eq("id", u.id);
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success("Unit renamed");
    cancelEdit();
    onChanged();
  };

  const handleDelete = async (u: DyeingUnit) => {
    const ok = await confirm({
      title: "Delete dyeing unit?",
      description: `"${u.name}" will be removed from the list. Existing log entries that already reference it will be kept as-is.`,
      destructive: true,
      confirmText: "Delete",
    });
    if (!ok) return;
    setBusyId(u.id);
    const { error } = await supabase.from("dyeing_units").delete().eq("id", u.id);
    setBusyId(null);
    if (error) return toast.error(error.message);
    toast.success("Unit deleted");
    onChanged();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md font-[Poppins]">
        <DialogHeader>
          <DialogTitle className="font-[Poppins] text-lg font-semibold">
            Manage Dyeing Units
          </DialogTitle>
          <DialogDescription className="font-[Poppins]">
            Add, rename, or remove vendor names used across Out-Source entries.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="New dyeing unit name"
            className="h-9"
          />
          <Button type="button" onClick={handleAdd} disabled={adding} className="font-[Poppins]">
            <Plus className="mr-1 h-4 w-4" />
            Add
          </Button>
        </div>

        <div className="max-h-[50vh] overflow-y-auto rounded-md border border-border">
          {units.length === 0 ? (
            <div className="p-4 text-center text-sm text-muted-foreground">
              No units yet — add your first one above.
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {units.map((u) => {
                const isEditing = editingId === u.id;
                const busy = busyId === u.id;
                return (
                  <li key={u.id} className="flex items-center gap-2 px-3 py-2">
                    {isEditing ? (
                      <>
                        <Input
                          autoFocus
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              saveEdit(u);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              cancelEdit();
                            }
                          }}
                          className="h-8 flex-1"
                        />
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => saveEdit(u)}
                          className="h-8 w-8 text-emerald-600 hover:bg-emerald-500/10"
                          aria-label="Save"
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          onClick={cancelEdit}
                          className="h-8 w-8 text-muted-foreground"
                          aria-label="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <span className="flex-1 truncate text-sm">{u.name}</span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => startEdit(u)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          aria-label="Rename"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => handleDelete(u)}
                          className="h-8 w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
