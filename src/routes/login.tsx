import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth";
import { getLoginStats } from "@/lib/stats.functions";
import { toast } from "sonner";
import { Factory, Info } from "lucide-react";

export const Route = createFileRoute("/login")({
  head: () => ({
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400..700&family=Space+Grotesk:wght@500..700&display=swap",
      },
    ],
    meta: [{ title: "Sign in · Shanthi Garments ERP" }],
  }),
  component: LoginPage,
});

const HEADING_FONT = "'Space Grotesk', ui-sans-serif, system-ui, sans-serif";
const BODY_FONT = "'DM Sans', ui-sans-serif, system-ui, sans-serif";

function LoginPage() {
  const { signIn, session, loading } = useAuth();
  const nav = useNavigate();
  const mode = "signin" as const;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [busy, setBusy] = useState(false);

  const fetchStats = useServerFn(getLoginStats);
  const { data: stats } = useQuery({
    queryKey: ["login-stats"],
    queryFn: () => fetchStats(),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (session && !loading) nav({ to: "/app" });
  }, [session, loading, nav]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await signIn(email, password);
    setBusy(false);
    if (error) toast.error(error);
  }

  return (
    <div
      className="flex min-h-screen w-full bg-[#e8edf3]"
      style={{ fontFamily: BODY_FONT }}
    >
      {/* Brand Panel (Left) */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0f1b3d] p-12 lg:flex lg:w-1/2 xl:p-16">
        {/* Grid pattern */}
        <div className="absolute inset-0 opacity-[0.08]">
          <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="loginGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="white" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#loginGrid)" />
          </svg>
        </div>
        {/* Soft glow */}
        <div className="pointer-events-none absolute -left-32 top-1/3 h-96 w-96 rounded-full bg-[#3b6fa0]/20 blur-3xl" />

        <div className="relative z-10">
          <div className="mb-12 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#3b6fa0]">
              <Factory className="h-6 w-6 text-white" strokeWidth={2} />
            </div>
            <span
              className="text-xl font-bold tracking-tight text-white"
              style={{ fontFamily: HEADING_FONT }}
            >
              SHANTHI GARMENTS
            </span>
          </div>

          <h1
            className="mb-6 max-w-md text-4xl font-bold leading-tight text-white xl:text-5xl"
            style={{ fontFamily: HEADING_FONT }}
          >
            Your Factory, At a Glance.
          </h1>
          <p className="max-w-sm text-base text-[#e8edf3]/70 xl:text-lg">
            Your daily production, orders, fabric stock, and worker records — all in one place. Built for the way you run your business.
          </p>
        </div>

        {/* Factory Stats */}
        <div className="relative z-10 grid max-w-md grid-cols-3 gap-4 rounded-2xl border border-white/10 bg-[#1e3a5f]/50 p-6 backdrop-blur-md">
          <div>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#3b6fa0]">
              Active Orders
            </p>
            <p className="text-2xl font-bold tracking-tight text-white">
              {stats?.activeOrders ?? 0}
            </p>
            <p className="mt-0.5 text-[10px] text-[#e8edf3]/50">In progress</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#3b6fa0]">
              Today&apos;s Output
            </p>
            <p className="text-2xl font-bold tracking-tight text-white">
              {stats?.todayOutput ?? 0}
            </p>
            <p className="mt-0.5 text-[10px] text-[#e8edf3]/50">Pieces completed</p>
          </div>
          <div className="border-l border-white/10 pl-4">
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#3b6fa0]">
              Pending Dispatch
            </p>
            <p className="text-2xl font-bold tracking-tight text-white">
              {stats?.pendingDispatch ?? 0}
            </p>
            <p className="mt-0.5 text-[10px] text-[#e8edf3]/50">Ready to ship</p>
          </div>
        </div>
      </div>

      {/* Sign-in Panel (Right) */}
      <div className="z-20 flex w-full items-center justify-center bg-white p-6 shadow-2xl sm:p-8 lg:w-1/2 lg:p-16 xl:p-24">
        <div className="w-full max-w-md">
          <div className="mb-10">
            <div className="mb-4 inline-block rounded-full bg-[#e8edf3] px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#1e3a5f]">
              Shanthi Garments — Owner Portal
            </div>
            <h2
              className="mb-2 text-3xl font-bold text-[#0f1b3d]"
              style={{ fontFamily: HEADING_FONT }}
            >
              Sign In
            </h2>
            <p className="text-slate-500">
              Enter your manufacturing credentials to proceed.
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-6">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold uppercase tracking-wide text-[#0f1b3d]">
                Work Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@shanthigarments.com"
                className="w-full rounded-xl border border-[#e8edf3] bg-[#e8edf3]/40 px-4 py-3 text-[#0f1b3d] outline-none transition-all placeholder:text-slate-400 focus:border-transparent focus:ring-2 focus:ring-[#3b6fa0]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold uppercase tracking-wide text-[#0f1b3d]">
                  Password
                </label>
                <span className="text-xs font-medium text-slate-400">Min. 6 characters</span>
              </div>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#e8edf3] bg-[#e8edf3]/40 px-4 py-3 text-[#0f1b3d] outline-none transition-all placeholder:text-slate-400 focus:border-transparent focus:ring-2 focus:ring-[#3b6fa0]"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#0f1b3d] py-4 font-bold text-white shadow-lg shadow-[#0f1b3d]/20 transition-all hover:bg-[#1e3a5f] active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? "Please wait…" : "Sign In to Dashboard"}
            </button>
          </form>

          <div className="mt-8 flex flex-col items-center gap-4 border-t border-[#e8edf3] pt-8">
            <div className="flex w-full items-center gap-2 rounded-lg border border-amber-100 bg-amber-50 px-4 py-2">
              <Info className="h-4 w-4 shrink-0 text-amber-600" />
              <span className="text-[11px] font-medium text-amber-800">
                New accounts are created by an administrator.{" "}
                <Link to="/" className="underline">
                  Back home
                </Link>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
