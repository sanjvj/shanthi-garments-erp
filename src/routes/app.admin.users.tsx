import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Shield, UserCog, Users as UsersIcon, Pencil, Lock, KeyRound } from "lucide-react";
import { useState } from "react";
import { UserPermissionsDialog } from "@/components/admin/UserPermissionsDialog";
import { SetPinDialog } from "@/components/admin/SetPinDialog";

export const Route = createFileRoute("/app/admin/users")({
  component: UsersPage,
});

type UserRole = { id: string; user_id: string; role: "admin" | "staff"; created_at: string };
type Profile = { user_id: string; first_name: string | null; last_name: string | null; email: string | null };

function UsersPage() {
  const { role, user, loading } = useAuth();
  const qc = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [editRow, setEditRow] = useState<(UserRole & { profile: Profile | null }) | null>(null);
  const [editForm, setEditForm] = useState({ firstName: "", lastName: "", email: "" });
  const [permsOpen, setPermsOpen] = useState(false);
  const [permsRow, setPermsRow] = useState<(UserRole & { profile: Profile | null }) | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pinRow, setPinRow] = useState<(UserRole & { profile: Profile | null }) | null>(null);

  const pinStatusQ = useQuery({
    queryKey: ["qe_pin_status"],
    queryFn: async () => {
      // @ts-ignore rpc
      const { data, error } = await supabase.rpc("qe_admin_list_pin_status");
      if (error) throw error;
      const m = new Map<string, boolean>();
      ((data ?? []) as { user_id: string; has_pin: boolean }[]).forEach((r) => m.set(r.user_id, r.has_pin));
      return m;
    },
  });

  const q = useQuery({
    queryKey: ["user_roles_admin"],
    queryFn: async () => {
      const [{ data: roles, error: rErr }, { data: profiles, error: pErr }] = await Promise.all([
        supabase.from("user_roles").select("*").order("created_at"),
        supabase.from("profiles").select("user_id, first_name, last_name, email"),
      ]);
      if (rErr) throw rErr;
      if (pErr) throw pErr;
      const map = new Map<string, Profile>();
      (profiles ?? []).forEach((p) => map.set(p.user_id, p as Profile));
      return (roles ?? []).map((r) => ({ ...(r as UserRole), profile: map.get((r as UserRole).user_id) ?? null }));
    },
  });

  const setRole = useMutation({
    mutationFn: async ({ row, newRole }: { row: UserRole; newRole: "admin" | "staff" }) => {
      await supabase.from("user_roles").delete().eq("user_id", row.user_id);
      const { error } = await supabase.from("user_roles").insert({ user_id: row.user_id, role: newRole });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["user_roles_admin"] }); toast.success("Role updated"); },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateProfile = useMutation({
    mutationFn: async ({ userId, firstName, lastName, email }: { userId: string; firstName: string; lastName: string; email: string }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ first_name: firstName || null, last_name: lastName || null, email: email || null })
        .eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["user_roles_admin"] });
      toast.success("Profile updated");
      setEditOpen(false);
      setEditRow(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openEdit = (r: UserRole & { profile: Profile | null }) => {
    setEditRow(r);
    setEditForm({
      firstName: r.profile?.first_name ?? "",
      lastName: r.profile?.last_name ?? "",
      email: r.profile?.email ?? "",
    });
    setEditOpen(true);
  };

  if (loading || !role) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        Checking permissions…
      </div>
    );
  }
  if (role !== "admin") return <Navigate to="/app" />;

  const rows = q.data ?? [];
  const admins = rows.filter((r) => r.role === "admin").length;
  const staff = rows.filter((r) => r.role === "staff").length;

  return (
    <div className="space-y-4">
      <div className="erp-section-title">
        <h1>👥 Users &amp; Roles</h1>
        <span className="text-[11px] text-muted-foreground">
          First signup becomes admin automatically. Promote or demote users below.
        </span>
      </div>

      {/* Summary tiles */}
      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryTile icon={UsersIcon} label="Total Users" value={rows.length} color="#1e3a5f" />
        <SummaryTile icon={Shield} label="Admins" value={admins} color="#0F6E56" />
        <SummaryTile icon={UserCog} label="Staff" value={staff} color="#C58A1A" />
      </div>

      <div className="rounded-xl border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">All members</h2>
          <span className="text-[11px] text-muted-foreground">{rows.length} {rows.length === 1 ? "user" : "users"}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-[11px] uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">Name</th>
                <th className="px-4 py-2.5 text-left font-semibold">Email</th>
                <th className="px-4 py-2.5 text-center font-semibold">Role</th>
                <th className="px-4 py-2.5 text-center font-semibold">Joined</th>
                <th className="px-4 py-2.5 text-right font-semibold">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-muted-foreground">
                    No users yet.
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const isMe = r.user_id === user?.id;
                const first = r.profile?.first_name?.trim() ?? "";
                const last = r.profile?.last_name?.trim() ?? "";
                const fullName = `${first} ${last}`.trim();
                const email = r.profile?.email ?? "";
                const initials =
                  (first[0] ?? "") + (last[0] ?? "") ||
                  email.slice(0, 2).toUpperCase() ||
                  r.user_id.slice(0, 2).toUpperCase();
                return (
                  <tr key={r.id} className="border-t border-border hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold uppercase text-primary">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold text-foreground">
                              {fullName || <span className="italic text-muted-foreground">Unnamed user</span>}
                            </span>
                            {isMe && (
                              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                                you
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground/80">
                      {email ? <span className="text-sm">{email}</span> : <span className="text-xs text-muted-foreground">—</span>}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          r.role === "admin"
                            ? "bg-[#0F6E56]/12 text-[#0F6E56]"
                            : "bg-muted text-foreground/80"
                        }`}
                      >
                        {r.role === "admin" ? <Shield className="h-3 w-3" /> : <UserCog className="h-3 w-3" />}
                        {r.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs text-muted-foreground">
                      {new Date(r.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => openEdit(r)}
                          title="Edit profile"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => { setPermsRow(r); setPermsOpen(true); }}
                          title="Module permissions"
                        >
                          <Lock className="mr-1 h-3.5 w-3.5" /> Permissions
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => { setPinRow(r); setPinOpen(true); }}
                          title="Quick-entry PIN"
                        >
                          <KeyRound className="mr-1 h-3.5 w-3.5" />
                          {pinStatusQ.data?.get(r.user_id) ? "PIN ✓" : "Set PIN"}
                        </Button>
                        {!isMe ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setRole.mutate({ row: r, newRole: r.role === "admin" ? "staff" : "admin" })}
                          >
                            Make {r.role === "admin" ? "staff" : "admin"}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          New users sign up at <code className="rounded bg-background px-1.5 py-0.5 font-mono">/login</code> with first name, last name and email. They become <strong className="text-foreground">staff</strong> by default.
        </div>
      </div>

      {/* Edit Profile Modal */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit User Profile</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">First Name</Label>
              <Input
                id="firstName"
                value={editForm.firstName}
                onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
                placeholder="Enter first name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">Last Name</Label>
              <Input
                id="lastName"
                value={editForm.lastName}
                onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
                placeholder="Enter last name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="Enter email address"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (!editRow) return;
                  updateProfile.mutate({
                    userId: editRow.user_id,
                    firstName: editForm.firstName.trim(),
                    lastName: editForm.lastName.trim(),
                    email: editForm.email.trim(),
                  });
                }}
                disabled={updateProfile.isPending}
              >
                {updateProfile.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {permsRow && (
        <UserPermissionsDialog
          open={permsOpen}
          onOpenChange={(o) => { setPermsOpen(o); if (!o) setPermsRow(null); }}
          userId={permsRow.user_id}
          userName={
            [permsRow.profile?.first_name, permsRow.profile?.last_name].filter(Boolean).join(" ").trim() ||
            permsRow.profile?.email ||
            "this user"
          }
          isAdmin={permsRow.role === "admin"}
        />
      )}

      {pinRow && (
        <SetPinDialog
          open={pinOpen}
          onOpenChange={(o) => { setPinOpen(o); if (!o) setPinRow(null); }}
          userId={pinRow.user_id}
          userName={
            [pinRow.profile?.first_name, pinRow.profile?.last_name].filter(Boolean).join(" ").trim() ||
            pinRow.profile?.email ||
            "this user"
          }
          hasPin={!!pinStatusQ.data?.get(pinRow.user_id)}
        />
      )}
    </div>
  );
}

function SummaryTile({
  icon: Icon, label, value, color,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div
      className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm"
      style={{ borderLeft: `4px solid ${color}` }}
    >
      <div
        className="flex h-10 w-10 items-center justify-center rounded-lg"
        style={{ background: `${color}1f`, color }}
      >
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <div className="text-2xl font-bold leading-none text-foreground">{value}</div>
        <div className="mt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}
