import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

// PUBLIC ENDPOINT — intentionally callable without authentication so the
// login page can show high-level activity counters. Uses the service-role
// client because all data tables require authenticated SELECT via RLS.
// SECURITY: The return shape is a strict allow-list of three integer counts.
// DO NOT add any field that exposes row contents, user info, or identifiers.
type PublicLoginStats = { activeOrders: number; todayOutput: number; pendingDispatch: number };

export const getLoginStats = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicLoginStats> => {
  const today = new Date().toISOString().slice(0, 10);

  const { data: pipeModule } = await supabaseAdmin.from("modules").select("id").eq("slug", "pipe").maybeSingle();
  const { data: pfModule } = await supabaseAdmin.from("modules").select("id").eq("slug", "pf").maybeSingle();

  let activeOrders = 0;
  let pendingDispatch = 0;
  if (pipeModule) {
    const { data: pipeTables } = await supabaseAdmin.from("module_tables").select("id").eq("module_id", pipeModule.id);
    const pipeTableIds = (pipeTables ?? []).map((r) => r.id);
    if (pipeTableIds.length > 0) {
      const { data: pipeRows } = await supabaseAdmin.from("data_rows").select("values").in("table_id", pipeTableIds);
      for (const r of pipeRows ?? []) {
        const stage = (r.values as Record<string, unknown>)?.stage;
        if (stage === "Finished") pendingDispatch += 1;
        else activeOrders += 1;
      }
    }
  }

  let todayOutput = 0;
  if (pfModule) {
    const { data: pfTables } = await supabaseAdmin.from("module_tables").select("id").eq("module_id", pfModule.id);
    const pfTableIds = (pfTables ?? []).map((r) => r.id);
    if (pfTableIds.length > 0) {
      const { data: pfRows } = await supabaseAdmin.from("data_rows").select("values").in("table_id", pfTableIds);
      for (const r of pfRows ?? []) {
        const date = (r.values as Record<string, unknown>)?.date;
        if (date === today) todayOutput += 1;
      }
    }
  }

  return { activeOrders, todayOutput, pendingDispatch };
});
