import { z } from "zod";
import { CANDIDATE_STAGE_KINDS, type StageKind } from "./schemas";

/**
 * Saved views on the candidates list: a name and the list's filters. Pure and
 * browser-safe; stored filters are re-read on the way out, since jsonb isn't
 * schema-checked.
 */

export const MAX_VIEWS = 30;

export type ViewFilters = { q?: string; stage?: StageKind; job?: string };

const filtersSchema = z.object({
  q: z.string().trim().max(100).optional().transform((v) => v || undefined),
  stage: z.enum(CANDIDATE_STAGE_KINDS).optional(),
  job: z.uuid().optional(),
});

/** Whatever is stored, as filters we can use (unknown or broken values dropped). */
export function readViewFilters(raw: unknown): ViewFilters {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: ViewFilters = {};
  const q = filtersSchema.shape.q.safeParse(obj.q);
  if (q.success && q.data) out.q = q.data;
  const stage = filtersSchema.shape.stage.safeParse(obj.stage);
  if (stage.success && stage.data) out.stage = stage.data;
  const job = filtersSchema.shape.job.safeParse(obj.job);
  if (job.success && job.data) out.job = job.data;
  return out;
}

/** The candidates list URL for a set of filters. */
export function viewHref(f: ViewFilters): string {
  const sp = new URLSearchParams();
  if (f.q) sp.set("q", f.q);
  if (f.stage) sp.set("stage", f.stage);
  if (f.job) sp.set("job", f.job);
  const s = sp.toString();
  return s ? `/dashboard/candidates?${s}` : "/dashboard/candidates";
}

export function sameFilters(a: ViewFilters, b: ViewFilters): boolean {
  return (a.q ?? "") === (b.q ?? "") && (a.stage ?? "") === (b.stage ?? "") && (a.job ?? "") === (b.job ?? "");
}

export const saveViewSchema = z.object({
  name: z.string().trim().min(1, "Name the view").max(60, "Use 60 characters or fewer"),
  shared: z.boolean().default(false),
  filters: filtersSchema,
});
export type SaveViewInput = z.input<typeof saveViewSchema>;
