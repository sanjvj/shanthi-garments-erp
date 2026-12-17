import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/lib/auth";
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { AppTopbar } from "@/components/app-topbar";
import { BreadcrumbBar } from "@/components/breadcrumb-bar";

export const Route = createFileRoute("/app")({
  component: AppLayout,
});

const MIN_W = 200;
const MAX_W = 480;
const DEFAULT_W = 280;
const STORAGE_KEY = "sidebar:width";

function AppLayout() {
  const { session, loading } = useAuth();
  const nav = useNavigate();

  const [width, setWidth] = useState<number>(() => {
    if (typeof window === "undefined") return DEFAULT_W;
    const v = Number(window.localStorage.getItem(STORAGE_KEY));
    return v >= MIN_W && v <= MAX_W ? v : DEFAULT_W;
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, String(width));
    }
  }, [width]);

  useEffect(() => {
    if (!loading && !session) nav({ to: "/login" });
  }, [session, loading, nav]);

  if (loading || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        Loading…
      </div>
    );
  }

  return (
    <SidebarProvider
      style={{
        "--sidebar-width": `${width}px`,
        "--sidebar-width-icon": "3.25rem",
      } as React.CSSProperties}
    >
      <AppSidebar />
      <ResizeHandle width={width} setWidth={setWidth} />
      <SidebarInset className="bg-background">
        <AppTopbar />
        <BreadcrumbBar />
        <main className="flex-1 overflow-auto p-3 sm:p-4 lg:p-6 xl:p-8">
          <div className="mx-auto w-full max-w-[1600px] 2xl:max-w-[1800px] 3xl:max-w-[2200px]">
            <Outlet />
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function ResizeHandle({
  width,
  setWidth,
}: {
  width: number;
  setWidth: (w: number) => void;
}) {
  const { state, isMobile } = useSidebar();
  const draggingRef = useRef(false);
  const [hover, setHover] = useState(false);
  const [dragging, setDragging] = useState(false);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    draggingRef.current = true;
    setDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(MAX_W, Math.max(MIN_W, e.clientX));
      setWidth(next);
    },
    [setWidth],
  );

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    draggingRef.current = false;
    setDragging(false);
    try {
      (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
  }, []);

  const onDoubleClick = useCallback(() => setWidth(DEFAULT_W), [setWidth]);

  if (isMobile || state === "collapsed") return null;

  const active = hover || dragging;

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className="group fixed inset-y-0 z-50 hidden w-1.5 -translate-x-1/2 cursor-col-resize md:block"
      style={{ left: `${width}px` }}
    >
      <div
        className={`mx-auto h-full w-px transition-colors duration-150 ${
          active ? "bg-primary/60" : "bg-transparent"
        }`}
      />
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-12 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-150 ${
          active ? "bg-primary shadow-[0_0_12px_rgba(59,111,160,0.6)]" : "bg-sidebar-border/60 opacity-0 group-hover:opacity-100"
        }`}
      />
    </div>
  );
}
