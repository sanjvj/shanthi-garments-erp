import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Settings, Users, Factory, ShieldCheck, Database, BookOpen, Plus, Layout } from "lucide-react";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useMyPermissions } from "@/lib/use-permissions";

type Module = { id: string; slug: string; name: string; icon: string | null };

export function AppSidebar() {
  const { role, session } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const perms = useMyPermissions();

  const { data: allModules = [] } = useQuery({
    queryKey: ["modules"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("modules").select("id, slug, name, icon").eq("hidden", false).order("sort_order");
      if (error) throw error;
      return data as Module[];
    },
    enabled: !!session,
  });

  const modules = allModules.filter((m) => perms.canSee(m.id));

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border/40 [&_[data-sidebar=sidebar]]:bg-[image:var(--sidebar-glow),var(--sidebar-gradient)] [&_[data-sidebar=sidebar]]:shadow-[inset_-1px_0_0_rgba(255,255,255,0.04)]"
    >
      <SidebarHeader className="px-4 py-4 group-data-[collapsible=icon]:px-2">
        <Link to="/app" className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sidebar-primary to-[#1e3a5f] text-sidebar-primary-foreground shadow-lg shadow-sidebar-primary/20 ring-1 ring-white/10">
            <Factory className="h-5 w-5" strokeWidth={2} />
          </div>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <div className="font-display truncate text-sm font-bold tracking-tight text-sidebar-accent-foreground">
              Shanthi ERP
            </div>
            <div className="truncate text-[10px] font-medium uppercase tracking-[0.14em] text-sidebar-foreground/55">
              Saree · Manufacturing
            </div>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="gap-2 px-3 py-2 group-data-[collapsible=icon]:px-1.5">
        <SidebarGroup className="p-0">
          <SidebarGroupLabel className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/45">
            Modules
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {modules.map((m) => {
                const to = `/app/m/${m.slug}`;
                const active = pathname === to;
                return (
                  <SidebarMenuItem key={m.id}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={m.name}
                      className={
                        "group/menu relative h-10 rounded-lg px-3 text-sidebar-foreground/85 transition-all duration-200 hover:bg-white/5 hover:text-white data-[active=true]:bg-gradient-to-r data-[active=true]:from-sidebar-accent data-[active=true]:to-sidebar-accent/40 data-[active=true]:text-white data-[active=true]:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                      }
                    >
                      <Link to="/app/m/$slug" params={{ slug: m.slug }}>
                        {active && (
                          <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-gradient-to-b from-sidebar-primary to-[#5b8bc4] shadow-[0_0_8px_rgba(91,139,196,0.5)] group-data-[collapsible=icon]:hidden" />
                        )}
                        <span className="text-base leading-none">{m.icon ?? "📁"}</span>
                        <span className="text-[15px] font-bold tracking-tight">{m.name}</span>
                      </Link>
                    </SidebarMenuButton>
                    {perms.canEdit(m.id) && (
                      <SidebarMenuAction asChild showOnHover>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            navigate({
                              to: "/app/m/$slug",
                              params: { slug: m.slug },
                              search: { action: `new-${Date.now()}` },
                            });
                          }}
                          aria-label={`Quick add to ${m.name}`}
                          title={`Quick add to ${m.name}`}
                          className="text-sidebar-foreground/55 hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </SidebarMenuAction>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {role === "admin" && (
          <SidebarGroup className="p-0 pt-2">
            <SidebarGroupLabel className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/45">
              Admin
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith("/app/admin/schema")}
                    tooltip="Schema"
                    className="h-10 rounded-lg px-3 text-sidebar-foreground/85 transition-all duration-200 hover:bg-white/5 hover:text-white data-[active=true]:bg-gradient-to-r data-[active=true]:from-sidebar-accent data-[active=true]:to-sidebar-accent/40 data-[active=true]:text-white"
                  >
                    <Link to="/app/admin/schema">
                      <Settings className="h-4 w-4" />
                      <span className="text-[15px] font-bold tracking-tight">Schema</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith("/app/admin/master-data")}
                    tooltip="Master Data"
                    className="h-10 rounded-lg px-3 text-sidebar-foreground/85 transition-all duration-200 hover:bg-white/5 hover:text-white data-[active=true]:bg-gradient-to-r data-[active=true]:from-sidebar-accent data-[active=true]:to-sidebar-accent/40 data-[active=true]:text-white"
                  >
                    <Link to="/app/admin/master-data">
                      <Database className="h-4 w-4" />
                      <span className="text-[15px] font-bold tracking-tight">Master Data</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith("/app/settings/fields")}
                    tooltip="Form Layouts"
                    className="h-10 rounded-lg px-3 text-sidebar-foreground/85 transition-all duration-200 hover:bg-white/5 hover:text-white data-[active=true]:bg-gradient-to-r data-[active=true]:from-sidebar-accent data-[active=true]:to-sidebar-accent/40 data-[active=true]:text-white"
                  >
                    <Link to="/app/settings/fields">
                      <Layout className="h-4 w-4" />
                      <span className="text-[15px] font-bold tracking-tight">Form Layouts</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname.startsWith("/app/admin/users")}
                    tooltip="Users"
                    className="h-10 rounded-lg px-3 text-sidebar-foreground/85 transition-all duration-200 hover:bg-white/5 hover:text-white data-[active=true]:bg-gradient-to-r data-[active=true]:from-sidebar-accent data-[active=true]:to-sidebar-accent/40 data-[active=true]:text-white"
                  >
                    <Link to="/app/admin/users">
                      <Users className="h-4 w-4" />
                      <span className="text-[15px] font-bold tracking-tight">Users</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        <SidebarGroup className="p-0 pt-2">
          <SidebarGroupLabel className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-foreground/45">
            Help
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  isActive={pathname.startsWith("/app/help/sop")}
                  tooltip="Help & SOP"
                  className="h-10 rounded-lg px-3 text-sidebar-foreground/85 transition-all duration-200 hover:bg-white/5 hover:text-white data-[active=true]:bg-gradient-to-r data-[active=true]:from-sidebar-accent data-[active=true]:to-sidebar-accent/40 data-[active=true]:text-white"
                >
                  <Link to="/app/help/sop">
                    <BookOpen className="h-4 w-4" />
                    <span className="text-[15px] font-bold tracking-tight">Help &amp; SOP</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-3 group-data-[collapsible=icon]:p-2">
        <div className="flex items-center gap-2.5 rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5 backdrop-blur-sm group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:py-1">
          <ShieldCheck className="h-4 w-4 shrink-0 text-sidebar-primary" />
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <div className="text-[11px] font-semibold leading-tight text-sidebar-accent-foreground">
              Enterprise
            </div>
            <div className="text-[9px] uppercase tracking-wider text-sidebar-foreground/55">
              v1.0 · Secure
            </div>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
