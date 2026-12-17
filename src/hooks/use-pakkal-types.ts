import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Canonical "Pakkal Names" option_list. The Pakkal Supplier form writes new
// names here (via the manage-list button), and the Production Flow's
// Pakkal Details editor reads them so its pakkal-type dropdown always mirrors
// the master Pakkal Names list.
const PAKKAL_NAMES_LIST_ID = "c1111111-0000-4000-8000-000000000002";

export const PAKKAL_TYPES_QUERY_KEY = ["pakkal-types"] as const;

/**
 * Returns the active values from the Pakkal Names master list.
 * Used by the Pakkal Details editor inside the Production Flow dialog so the
 * pakkal-type dropdown stays in lock-step with the Pakkal master list.
 */
export function usePakkalTypes() {
  return useQuery({
    queryKey: PAKKAL_TYPES_QUERY_KEY,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from("option_values")
        .select("value")
        .eq("list_id", PAKKAL_NAMES_LIST_ID)
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;

      const seen = new Map<string, string>(); // lowercased -> original
      for (const row of data ?? []) {
        const raw = (row as { value?: unknown })?.value;
        if (typeof raw !== "string") continue;
        const trimmed = raw.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (!seen.has(key)) seen.set(key, trimmed);
      }
      return Array.from(seen.values());
    },
    staleTime: 60_000,
  });
}
