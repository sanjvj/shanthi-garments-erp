import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/app/")({
  component: AppIndex,
});

function AppIndex() {
  const { data, isLoading } = useQuery({
    queryKey: ["modules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modules").select("*").eq("hidden", false).order("sort_order").limit(1);
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Loading…</div>;
  const first = data?.[0];
  if (!first) {
    return (
      <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        No modules yet. <a href="/app/admin/schema" className="text-primary underline">Open Schema editor</a> to add some.
      </div>
    );
  }
  return <Navigate to="/app/m/$slug" params={{ slug: first.slug }} />;
}
