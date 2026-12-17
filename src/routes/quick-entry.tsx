import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { LogOut, ArrowLeft, PackagePlus, KeyRound } from "lucide-react";

export const Route = createFileRoute("/quick-entry")({
  head: () => ({
    meta: [
      { title: "Quick Entry" },
      { name: "description", content: "Sign in with your 4-digit PIN to add entries." },
    ],
  }),
  component: QuickEntryPage,
});

const SESSION_KEY = "qe_session_v1";

type Session = { token: string; expires_at: string; name: string };

function loadSession(): Session | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (new Date(s.expires_at).getTime() < Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function saveSession(s: Session) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
}

function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

function QuickEntryPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [tableId, setTableId] = useState<string | null>(null);

  useEffect(() => {
    setSession(loadSession());
  }, []);

  const handleLogout = async () => {
    if (session) {
      // @ts-ignore rpc
      await supabase.rpc("qe_logout", { _token: session.token });
    }
    clearSession();
    setSession(null);
    setTableId(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-primary" />
            <h1 className="text-lg font-semibold">Quick Entry</h1>
          </div>
          {session && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted-foreground">Signed in as</span>
              <span className="font-semibold">{session.name}</span>
              <Button size="sm" variant="outline" onClick={handleLogout}>
                <LogOut className="mr-1 h-3.5 w-3.5" /> Sign out
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {!session ? (
          <LoginCard onLogin={(s) => { saveSession(s); setSession(s); }} />
        ) : !tableId ? (
          <ModulePicker session={session} onPick={setTableId} onExpired={handleLogout} />
        ) : (
          <EntryForm
            session={session}
            tableId={tableId}
            onBack={() => setTableId(null)}
            onExpired={handleLogout}
          />
        )}
      </main>
    </div>
  );
}

/* ---------------- Login ---------------- */

function LoginCard({ onLogin }: { onLogin: (s: Session) => void }) {
  const [userId, setUserId] = useState("");
  const [pin, setPin] = useState("");

  const opsQ = useQuery({
    queryKey: ["qe_operators"],
    queryFn: async () => {
      // @ts-ignore rpc
      const { data, error } = await supabase.rpc("qe_list_operators");
      if (error) throw error;
      return (data ?? []) as { user_id: string; name: string }[];
    },
  });

  const loginMut = useMutation({
    mutationFn: async () => {
      // @ts-ignore rpc
      const { data, error } = await supabase.rpc("qe_login", { _user_id: userId, _pin: pin });
      if (error) throw error;
      const row = (data?.[0] ?? null) as { token: string; expires_at: string; operator_name: string } | null;
      if (!row) throw new Error("Login failed");
      return { token: row.token, expires_at: row.expires_at, name: row.operator_name } as Session;
    },
    onSuccess: (s) => onLogin(s),
    onError: (e: Error) => toast.error(e.message),
  });

  const canSubmit = userId && /^[0-9]{4}$/.test(pin);

  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" /> Sign in
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => { e.preventDefault(); if (canSubmit) loginMut.mutate(); }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="operator">Who is entering?</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger id="operator">
                <SelectValue placeholder={opsQ.isLoading ? "Loading…" : "Select your name"} />
              </SelectTrigger>
              <SelectContent>
                {(opsQ.data ?? []).map((o) => (
                  <SelectItem key={o.user_id} value={o.user_id}>{o.name}</SelectItem>
                ))}
                {opsQ.data && opsQ.data.length === 0 && (
                  <div className="px-2 py-3 text-xs text-muted-foreground">
                    No operators have a PIN yet. Ask an admin to set one.
                  </div>
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pin">4-digit PIN</Label>
            <Input
              id="pin"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
              className="text-center text-2xl tracking-[0.5em]"
            />
          </div>
          <Button type="submit" className="w-full" disabled={!canSubmit || loginMut.isPending}>
            {loginMut.isPending ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/* ---------------- Module picker ---------------- */

type ModuleRow = {
  module_id: string;
  module_name: string;
  module_slug: string;
  module_icon: string | null;
  module_color: string | null;
  table_id: string;
  table_name: string;
};

function ModulePicker({
  session, onPick, onExpired,
}: {
  session: Session;
  onPick: (tableId: string) => void;
  onExpired: () => void;
}) {
  const q = useQuery({
    queryKey: ["qe_modules", session.token],
    queryFn: async () => {
      // @ts-ignore rpc
      const { data, error } = await supabase.rpc("qe_list_modules", { _token: session.token });
      if (error) {
        if (/Session expired/i.test(error.message)) onExpired();
        throw error;
      }
      return (data ?? []) as ModuleRow[];
    },
  });

  if (q.isLoading) return <div className="py-10 text-center text-sm text-muted-foreground">Loading…</div>;
  if (q.error) return <div className="py-10 text-center text-sm text-destructive">{(q.error as Error).message}</div>;

  const rows = q.data ?? [];
  if (rows.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          You don't have edit permission on any module. Ask an admin to grant access.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-muted-foreground">Pick what to add</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((r) => (
          <button
            key={r.table_id}
            onClick={() => onPick(r.table_id)}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 text-left shadow-sm transition hover:shadow-md hover:border-primary"
          >
            <div
              className="flex h-11 w-11 items-center justify-center rounded-lg text-xl"
              style={{ background: `${r.module_color ?? "#1e3a5f"}1f`, color: r.module_color ?? "#1e3a5f" }}
            >
              {r.module_icon || "📋"}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-foreground">{r.module_name}</div>
              <div className="truncate text-xs text-muted-foreground">{r.table_name}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Entry form (embeds the in-app RowFormDialog) ---------------- */

import { RowFormDialog, type FormColumn } from "@/components/row-form-dialog";
import type { Row } from "@/lib/formula";

type FormContext = {
  module_slug: string | null;
  table_name: string | null;
  columns: FormColumn[];
  options_by_list: Record<string, string[]>;
  pf_rows: Row[];
  wp_rows: Row[];
  inv_rows: Row[];
  pakkal_rows: Row[];
  ord_rows: Row[];
  extra_bill_options: string[];
};

function EntryForm({
  session, tableId, onBack, onExpired,
}: {
  session: Session;
  tableId: string;
  onBack: () => void;
  onExpired: () => void;
}) {
  const qc = useQueryClient();
  // Bumping this key resets RowFormDialog's internal state after a successful save.
  const [resetKey, setResetKey] = useState(0);

  const ctxQ = useQuery({
    queryKey: ["qe_form_context", session.token, tableId],
    queryFn: async () => {
      // @ts-ignore rpc
      const { data, error } = await supabase.rpc("qe_get_form_context", {
        _token: session.token, _table_id: tableId,
      });
      if (error) {
        if (/Session expired/i.test(error.message)) onExpired();
        throw error;
      }
      return (data ?? {}) as FormContext;
    },
  });

  const submitMut = useMutation({
    mutationFn: async (values: Row) => {
      const clean: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(values)) {
        if (v === "" || v === null || v === undefined) continue;
        clean[k] = v;
      }
      // @ts-ignore rpc
      const { error } = await supabase.rpc("qe_insert_row", {
        _token: session.token, _table_id: tableId, _values: clean as never,
      });
      if (error) {
        if (/Session expired/i.test(error.message)) onExpired();
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Entry added");
      setResetKey((n) => n + 1);
      qc.invalidateQueries({ queryKey: ["qe_form_context", session.token, tableId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const ctx = ctxQ.data;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="mr-1 h-3.5 w-3.5" /> Change module
        </Button>
        {ctx?.table_name && (
          <div className="text-xs text-muted-foreground">
            Module: <span className="font-semibold text-foreground">{ctx.table_name}</span>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New entry</CardTitle>
        </CardHeader>
        <CardContent>
          {ctxQ.isLoading || !ctx ? (
            <div className="py-6 text-center text-sm text-muted-foreground">Loading fields…</div>
          ) : (
            <RowFormDialog
              key={resetKey}
              open
              embedded
              publicMode
              mode="add"
              onOpenChange={() => { /* embedded — parent owns lifecycle */ }}
              tableName={ctx.table_name ?? ""}
              tableId={tableId}
              moduleSlug={ctx.module_slug ?? undefined}
              columns={ctx.columns ?? []}
              initial={{} as Row}
              optsByList={ctx.options_by_list ?? {}}
              pfRows={ctx.pf_rows ?? []}
              wpRows={ctx.wp_rows ?? []}
              invRows={ctx.inv_rows ?? []}
              pakkalRows={ctx.pakkal_rows ?? []}
              ordRows={ctx.ord_rows ?? []}
              extraBillOptions={ctx.extra_bill_options ?? []}
              saving={submitMut.isPending}
              onSubmit={(values) => submitMut.mutate(values)}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

