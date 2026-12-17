import { useState, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";

type Module = { id: string; slug: string; name: string; icon: string | null };
type Permission = "view" | "edit" | "none";

export function UserPermissionsDialog({
  open,
  onOpenChange,
  userId,
  userName,
  isAdmin,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  userId: string;
  userName: string;
  isAdmin: boolean;
}) {
  const qc = useQueryClient();

  const { data: modules = [] } = useQuery({
    queryKey: ["modules", "all-for-perms"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modules")
        .select("id, slug, name, icon")
        .eq("hidden", false)
        .order("sort_order");
      if (error) throw error;
      return data as Module[];
    },
    enabled: open,
  });

  const { data: existing = [] } = useQuery({
    queryKey: ["user_module_permissions", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_module_permissions")
        .select("module_id, permission")
        .eq("user_id", userId);
      if (error) throw error;
      return data as Array<{ module_id: string; permission: "view" | "edit" }>;
    },
    enabled: open && !!userId,
  });

  const [state, setState] = useState<Record<string, Permission>>({});

  useEffect(() => {
    if (!open) return;
    const m: Record<string, Permission> = {};
    for (const mod of modules) m[mod.id] = "none";
    for (const r of existing) m[r.module_id] = r.permission;
    setState(m);
  }, [open, modules, existing]);

  const save = useMutation({
    mutationFn: async () => {
      // Delete entries set to "none"; upsert others
      const toDelete: string[] = [];
      const toUpsert: Array<{ user_id: string; module_id: string; permission: "view" | "edit" }> = [];
      for (const [moduleId, perm] of Object.entries(state)) {
        if (perm === "none") toDelete.push(moduleId);
        else toUpsert.push({ user_id: userId, module_id: moduleId, permission: perm });
      }
      if (toDelete.length) {
        const { error } = await supabase
          .from("user_module_permissions")
          .delete()
          .eq("user_id", userId)
          .in("module_id", toDelete);
        if (error) throw error;
      }
      if (toUpsert.length) {
        const { error } = await supabase
          .from("user_module_permissions")
          .upsert(toUpsert, { onConflict: "user_id,module_id" });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user_module_permissions", userId] });
      qc.invalidateQueries({ queryKey: ["my_module_permissions"] });
      toast.success("Permissions saved");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Module Permissions</DialogTitle>
          <DialogDescription>
            Set per-module access for <span className="font-semibold">{userName}</span>.
            {isAdmin && (
              <span className="mt-1 flex items-center gap-1 text-xs text-emerald-700">
                <ShieldCheck className="h-3 w-3" /> This user is an admin and already has full edit access to every module.
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-1.5 overflow-y-auto py-1">
          <div className="grid grid-cols-[1fr_repeat(3,80px)] items-center gap-2 border-b border-border px-2 pb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            <div>Module</div>
            <div className="text-center">None</div>
            <div className="text-center">View</div>
            <div className="text-center">Edit</div>
          </div>
          {modules.map((m) => {
            const cur = state[m.id] ?? "none";
            return (
              <div
                key={m.id}
                className="grid grid-cols-[1fr_repeat(3,80px)] items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="text-base">{m.icon ?? "📁"}</span>
                  <span className="truncate text-sm font-medium">{m.name}</span>
                </div>
                {(["none", "view", "edit"] as Permission[]).map((p) => (
                  <label
                    key={p}
                    className="flex cursor-pointer items-center justify-center"
                    title={p}
                  >
                    <input
                      type="radio"
                      name={`perm-${m.id}`}
                      checked={cur === p}
                      onChange={() => setState((s) => ({ ...s, [m.id]: p }))}
                      disabled={isAdmin}
                      className="h-4 w-4 accent-primary"
                    />
                  </label>
                ))}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending || isAdmin}>
            {save.isPending ? "Saving…" : "Save permissions"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
