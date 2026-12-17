import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PackageSearch } from "lucide-react";

export const Route = createFileRoute("/track")({
  head: () => ({
    meta: [
      { title: "Track Your Order" },
      { name: "description", content: "Enter your order or dispatch number to check status." },
    ],
  }),
  component: TrackPage,
});

type Result = {
  dispatch_no: string | null;
  dispatch_date: string | null;
  order_no: string | null;
  buyer_name: string | null;
  city: string | null;
  design: string | null;
  color: string | null;
  qty: number | null;
  status: string | null;
  transport: string | null;
  lr_no: string | null;
  remarks: string | null;
};

function TrackPage() {
  const [ref, setRef] = useState("");
  const [searched, setSearched] = useState(false);

  const lookup = useMutation({
    mutationFn: async (input: string): Promise<Result[]> => {
      const { data, error } = await (supabase as any).rpc("public_track_dispatch", {
        _ref: input.trim(),
      });
      if (error) throw error;
      return (data ?? []) as Result[];
    },
    onSuccess: () => setSearched(true),
  });

  const rows = lookup.data ?? [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f1b3d] via-[#15264a] to-[#1e3a5f] px-4 py-16">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="text-center text-white">
          <h1 className="text-3xl font-bold tracking-tight">Track Your Order</h1>
          <p className="mt-2 text-sm text-white/70">
            Enter your Order Number or Dispatch Number to check the latest status.
          </p>
        </div>

        <Card>
          <CardContent className="p-4">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (ref.trim()) lookup.mutate(ref);
              }}
            >
              <Input
                value={ref}
                onChange={(e) => setRef(e.target.value)}
                placeholder="e.g. ORD-001 or DN-2026-0042"
                className="flex-1"
              />
              <Button type="submit" disabled={!ref.trim() || lookup.isPending} className="gap-2">
                <PackageSearch className="h-4 w-4" />
                {lookup.isPending ? "Searching…" : "Track"}
              </Button>
            </form>
            {lookup.isError && (
              <p className="mt-2 text-sm text-destructive">Could not search. Please try again.</p>
            )}
          </CardContent>
        </Card>

        {searched && !lookup.isPending && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {rows.length > 0
                  ? `Found ${rows.length} dispatch ${rows.length === 1 ? "record" : "records"}`
                  : "No records found"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  We couldn't find anything matching "{ref}". Please double-check the number.
                </p>
              ) : (
                rows.map((r, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-border bg-muted/20 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-xs font-semibold text-foreground">
                        Dispatch {r.dispatch_no ?? "—"}
                      </div>
                      <Badge variant="secondary">{r.status ?? "In progress"}</Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                      <Field label="Order No" value={r.order_no} />
                      <Field label="Dispatch Date" value={r.dispatch_date} />
                      <Field label="Buyer" value={r.buyer_name} />
                      <Field label="City" value={r.city} />
                      <Field label="Design" value={r.design} />
                      <Field label="Color" value={r.color} />
                      <Field label="Quantity" value={r.qty?.toString() ?? null} />
                      <Field label="Transport" value={r.transport} />
                      <Field label="LR / AWB No" value={r.lr_no} />
                    </dl>
                    {r.remarks && (
                      <p className="mt-3 text-xs italic text-muted-foreground">{r.remarks}</p>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-foreground">{value || "—"}</dd>
    </>
  );
}
