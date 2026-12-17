// Runtime validation + safe JSON serialization for widget `config` values
// before they are written to the `widgets` table. Keeps the JSONB column
// aligned with the per-type shapes consumed by WidgetGrid / widgets.ts.

import { z } from "zod";
import type { Json } from "@/integrations/supabase/types";

export const WIDGET_TYPES = ["kpi_group", "kpi", "bar", "line", "pie", "table"] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];
export const WidgetTypeSchema = z.enum(WIDGET_TYPES);

const AggSchema = z.enum(["SUM", "AVG", "COUNT", "MIN", "MAX"]);

const id = z.string().trim().min(1).max(64);
const colKey = z.string().trim().min(1).max(64);
const limit = z.number().int().min(1).max(1000);

const KpiGroupConfig = z.object({
  kpi_ids: z.array(id).max(50),
}).strict();

const XYConfig = z.object({
  table_id: z.string().trim().max(64).default(""),
  x_column: z.string().trim().max(64).default(""),
  y_column: z.string().trim().max(64).default(""),
  agg: AggSchema.default("SUM"),
  limit: limit.optional(),
}).strict();

const PieConfig = z.object({
  table_id: z.string().trim().max(64).default(""),
  label_column: z.string().trim().max(64).default(""),
  value_column: z.string().trim().max(64).default(""),
  agg: AggSchema.default("SUM"),
  limit: limit.optional(),
}).strict();

const TableConfig = z.object({
  table_id: z.string().trim().max(64).default(""),
  columns: z.array(colKey).max(50).default([]),
  limit: limit.default(5),
}).strict();

const SCHEMAS: Record<WidgetType, z.ZodTypeAny> = {
  kpi_group: KpiGroupConfig,
  kpi: KpiGroupConfig,
  bar: XYConfig,
  line: XYConfig,
  pie: PieConfig,
  table: TableConfig,
};

/** Strip non-JSON values (undefined, functions, Dates, Maps, cycles, …). */
export function toJsonSafe(value: unknown): Json {
  try {
    return JSON.parse(JSON.stringify(value ?? {})) as Json;
  } catch {
    throw new Error("Widget config is not JSON-serializable");
  }
}

/** Validate `raw` against the schema for `type` and return a Json-safe value. */
export function validateWidgetConfig(type: string, raw: unknown): Json {
  const t = WidgetTypeSchema.parse(type);
  const parsed = SCHEMAS[t].parse(raw ?? {});
  return toJsonSafe(parsed);
}
