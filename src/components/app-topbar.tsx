import { Search, LogOut, ChevronDown, Sun, Moon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isDark = mounted && resolvedTheme === "dark";
  return (
    <button
      type="button"
      aria-label="Toggle theme"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
    >
      {mounted ? (
        isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4 opacity-0" />
      )}
    </button>
  );
}

export function AppTopbar() {
  const { user, role, signOut, session } = useAuth();

  const { data: uiText } = useQuery({
    queryKey: ["ui_text"],
    queryFn: async () => {
      const { data } = await supabase.from("ui_text").select("key, value");
      return Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
    },
    enabled: !!session,
  });

  const initials = (user?.email ?? "?")
    .split("@")[0]
    .split(/[._-]/)
    .map((s) => s[0]?.toUpperCase())
    .slice(0, 2)
    .join("");

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/80 px-2 sm:gap-3 sm:px-4 backdrop-blur-md">
      <SidebarTrigger className="h-8 w-8 shrink-0 rounded-md hover:bg-muted" />
      <Separator orientation="vertical" className="hidden h-6 sm:block" />

      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate font-display text-[12px] font-bold tracking-tight text-foreground sm:text-[14px]">
          {uiText?.["app.title"] ?? "Shanthi Garments ERP"}
        </span>
        <span className="hidden rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline">
          {uiText?.["biz.label"] ?? "Saree"}
        </span>
      </div>

      <div className="relative ml-4 hidden flex-1 max-w-md md:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search modules, records, customers…"
          className="h-9 rounded-lg border-border bg-muted/40 pl-9 text-xs focus-visible:ring-ring"
          disabled
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 rounded-md border border-border bg-card px-2 py-1 text-xs hover:bg-accent/10">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
              {initials || "U"}
            </div>
            <div className="hidden text-left sm:block">
              <div className="text-xs font-medium leading-tight text-foreground">{user?.email}</div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{role}</div>
            </div>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <div className="text-xs font-medium">{user?.email}</div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Role: {role}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => signOut()} className="text-destructive">
              <LogOut className="mr-2 h-3.5 w-3.5" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
