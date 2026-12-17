import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const layoutItemSchema = z.object({
  id: z.string().uuid(),
  sort_order: z.number().int().min(0).max(10_000),
  form_col_span: z.number().int().min(1).max(3),
});

const inputSchema = z.object({
  tableId: z.string().uuid(),
  items: z.array(layoutItemSchema).min(1).max(200),
});

export const saveColumnLayout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => inputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { userId } = context;

    // Admin gate
    const { data: roles, error: rolesErr } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    if (rolesErr) throw new Error(rolesErr.message);
    if (!roles?.some((r) => r.role === "admin")) {
      throw new Error("Admin role required");
    }

    // Verify all ids belong to the provided table_id (prevent cross-table edits)
    const ids = data.items.map((i) => i.id);
    const { data: existing, error: checkErr } = await supabaseAdmin
      .from("columns")
      .select("id, table_id")
      .in("id", ids);
    if (checkErr) throw new Error(checkErr.message);
    if (!existing || existing.length !== ids.length) {
      throw new Error("Some columns not found");
    }
    if (existing.some((c) => c.table_id !== data.tableId)) {
      throw new Error("Column does not belong to the specified table");
    }

    // Batch update via individual statements (Supabase doesn't support bulk UPDATE values)
    const results = await Promise.all(
      data.items.map((i) =>
        supabaseAdmin
          .from("columns")
          .update({ sort_order: i.sort_order, form_col_span: i.form_col_span })
          .eq("id", i.id),
      ),
    );
    for (const r of results) {
      if (r.error) throw new Error(r.error.message);
    }

    return { ok: true, updated: data.items.length };
  });
