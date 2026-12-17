import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export type ModulePerm = "view" | "edit";

type Row = { module_id: string; permission: ModulePerm };

/**
 * Returns the current user's module permissions.
 * Admins implicitly have 'edit' on every module.
 */
export function useMyPermissions() {
  const { user, role, loading } = useAuth();
  const q = useQuery({
    queryKey: ["my_module_permissions", user?.id],
    queryFn: async () => {
      if (!user) return [] as Row[];
      const { data, error } = await supabase
        .from("user_module_permissions")
        .select("module_id, permission")
        .eq("user_id", user.id);
      if (error) throw error;
      return (data ?? []) as Row[];
    },
    enabled: !!user,
  });

  const isAdmin = role === "admin";
  const byModuleId: Record<string, ModulePerm> = {};
  for (const r of q.data ?? []) byModuleId[r.module_id] = r.permission;

  function permFor(moduleId: string | null | undefined): ModulePerm | null {
    if (!moduleId) return null;
    if (isAdmin) return "edit";
    return byModuleId[moduleId] ?? null;
  }
  function canSee(moduleId: string): boolean {
    return permFor(moduleId) !== null;
  }
  function canEdit(moduleId: string): boolean {
    return permFor(moduleId) === "edit";
  }

  return {
    loading: loading || q.isLoading,
    isAdmin,
    byModuleId,
    permFor,
    canSee,
    canEdit,
  };
}
