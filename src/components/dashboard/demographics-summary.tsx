import { z } from "zod";
import { DEMOGRAPHIC_FIELDS, DEMOGRAPHIC_QUESTIONS, type DemographicField } from "@/lib/jobs/demographics";
import { createClient } from "@/lib/supabase/server";

/** Fewer responses than this and per-answer totals could point at individuals. */
export const MIN_RESPONSES = 5;

const summarySchema = z
  .object({ responses: z.number() })
  .catchall(z.unknown())
  .transform(({ responses, ...rest }) => ({
    responses,
    counts: Object.fromEntries(
      DEMOGRAPHIC_FIELDS.map((f) => [f, z.record(z.string(), z.number()).catch({}).parse(rest[f] ?? {})]),
    ) as Record<DemographicField, Record<string, number>>,
  }));

export type DemographicsSummaryData = z.output<typeof summarySchema>;

/**
 * Voluntary self-identification totals for one job. Owners and admins only (the
 * database returns null for anyone else); nothing here identifies a candidate.
 */
export async function DemographicsSummary({ orgId, jobId }: { orgId: string; jobId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("demographics_summary", { p_org: orgId, p_job: jobId });
  if (error) {
    console.error("demographics_summary failed", error);
    return null;
  }
  const parsed = summarySchema.safeParse(data);
  if (!parsed.success || parsed.data.responses === 0) return null;
  return <DemographicsTotals summary={parsed.data} />;
}

export function DemographicsTotals({ summary }: { summary: DemographicsSummaryData }) {
  const asked = DEMOGRAPHIC_FIELDS.filter((f) => Object.keys(summary.counts[f]).length > 0);
  return (
    <section aria-labelledby="eeo-heading" className="mt-10 rounded-xl bg-white p-5 ring-1 ring-stone-200">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="eeo-heading" className="font-semibold text-stone-950">
          Voluntary self-identification
        </h2>
        <p className="text-sm text-stone-500">
          {summary.responses} {summary.responses === 1 ? "response" : "responses"} · visible to owners and admins only
        </p>
      </div>
      {summary.responses < MIN_RESPONSES ? (
        <p className="mt-3 text-sm text-stone-600">
          Totals appear once at least {MIN_RESPONSES} candidates have responded, so no one can be singled out.
        </p>
      ) : (
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {asked.map((field) => {
            const question = DEMOGRAPHIC_QUESTIONS[field];
            const total = Object.values(summary.counts[field]).reduce((a, b) => a + b, 0);
            return (
              <div key={field}>
                <h3 className="text-sm font-medium text-stone-800">{question.label}</h3>
                <table className="mt-2 w-full text-sm">
                  <tbody>
                    {question.options.map((option) => {
                      const n = summary.counts[field][option.value] ?? 0;
                      return (
                        <tr key={option.value} className="border-t border-stone-100">
                          <th scope="row" className="py-1.5 pr-3 text-left font-normal text-stone-600">
                            {option.label}
                          </th>
                          <td className="py-1.5 text-right tabular-nums text-stone-900">{n}</td>
                          <td className="w-14 py-1.5 text-right tabular-nums text-stone-500">
                            {total ? `${Math.round((n / total) * 100)}%` : "–"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
