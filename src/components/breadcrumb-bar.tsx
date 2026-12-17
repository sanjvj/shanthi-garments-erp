import { Link, useRouterState } from "@tanstack/react-router";
import { ChevronRight, Home } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function BreadcrumbBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const { data: modules = [] } = useQuery({
    queryKey: ["modules"],
    queryFn: async () => {
      const { data } = await supabase.from("modules").select("slug, name");
      return data ?? [];
    },
  });

  const parts = pathname.split("/").filter(Boolean);
  const crumbs: { label: string; to?: string }[] = [{ label: "Home", to: "/app" }];

  if (parts[0] === "app") {
    if (parts[1] === "m" && parts[2]) {
      const mod = modules.find((m) => m.slug === parts[2]);
      crumbs.push({ label: mod?.name ?? parts[2] });
    } else if (parts[1] === "admin") {
      crumbs.push({ label: "Admin" });
      if (parts[2]) crumbs.push({ label: parts[2].charAt(0).toUpperCase() + parts[2].slice(1) });
    }
  }

  return (
    <div className="flex h-9 items-center gap-1.5 overflow-x-auto whitespace-nowrap border-b border-border bg-background/60 px-3 text-[11px] font-medium text-muted-foreground backdrop-blur-sm sm:px-5">
      {crumbs.map((c, i) => (
        <div key={i} className="flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="h-3 w-3 opacity-40" />}
          {i === 0 && <Home className="h-3 w-3 text-[#3b6fa0]" />}
          {c.to && i < crumbs.length - 1 ? (
            <Link to={c.to} className="transition-colors hover:text-foreground">{c.label}</Link>
          ) : (
            <span className={i === crumbs.length - 1 ? "font-semibold text-foreground" : ""}>{c.label}</span>
          )}
        </div>
      ))}

    </div>
  );
}
