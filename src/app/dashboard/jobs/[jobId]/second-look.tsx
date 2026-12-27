import Link from "next/link";
import { Card } from "@/components/dashboard/ui";
import { LocalTime } from "@/components/dashboard/motion";
import { plural } from "@/lib/dashboard/format";
import { getSecondLook } from "@/lib/dashboard/queries";
import { rejectionCategoryLabel } from "@/lib/dashboard/rejection";
import { RECOMMENDATIONS } from "@/lib/dashboard/schemas";
import { ratingsText, votesText } from "@/lib/dashboard/second-look";
import { InviteButton } from "./invite-button";

/** Past finalists who asked to be considered again, with the scorecards behind each one. An extra: never breaks the board. */
export async function SecondLook({ jobId }: { jobId: string }) {
  const people = await getSecondLook(jobId).catch((err) => {
    console.error("second look failed", err);
    return [];
  });
  if (people.length === 0) return null;

  return (
    <Card className="mb-6">
      <details className="group">
        <summary className="flex cursor-pointer items-center justify-between gap-4 rounded-xl px-5 py-4 select-none">
          <span>
            <span className="block text-sm font-semibold text-stone-950">Second look: {plural(people.length, "past finalist")}</span>
            <span className="mt-0.5 block text-sm text-stone-600">People you interviewed before who asked to hear about other roles.</span>
          </span>
          <span aria-hidden="true" className="text-stone-500 transition group-open:rotate-180">
            ▾
          </span>
        </summary>
        <div className="border-t border-stone-100 px-5 py-4">
          <p className="text-xs leading-5 text-stone-600">
            Listed because at least as many interviewers said yes as no. Same department first, then most recent. Nothing here is
            scored or ranked by AI. They only join this job if they apply.
          </p>
          <ul className="mt-2 divide-y divide-stone-100">
            {people.map((p) => (
              <li key={p.candidate_id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-4">
                <div className="min-w-0 flex-1 basis-80 text-sm">
                  <Link href={`/dashboard/applications/${p.application_id}`} className="font-medium text-brand-700 hover:underline">
                    {p.full_name}
                  </Link>
                  <p className="mt-0.5 text-stone-600">
                    {p.job_title}
                    {p.same_department && " (same department)"} ·{" "}
                    {p.withdrew ? "withdrew" : (rejectionCategoryLabel(p.rejection_category) ?? "not selected")},{" "}
                    <LocalTime iso={p.ended_at} />
                  </p>
                  <details className="mt-2">
                    <summary className="cursor-pointer font-medium text-stone-800">{votesText(p.scorecards)}</summary>
                    <ul className="mt-2 space-y-3 border-l border-stone-200 pl-4">
                      {p.scorecards.map((c) => (
                        <li key={c.id}>
                          <p className="text-stone-800">
                            <span className="font-medium">{RECOMMENDATIONS.find((r) => r.value === c.recommendation)?.label ?? "No recommendation"}</span>
                            {" · "}
                            {c.author}, {c.interview}
                          </p>
                          {ratingsText(c.ratings) && <p className="text-xs text-stone-600">{ratingsText(c.ratings)} (out of 4)</p>}
                          {c.notes && <p className="mt-1 break-words whitespace-pre-line text-stone-700">{c.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
                {p.invited_at ? (
                  <p className="text-sm text-stone-600">
                    Invited <LocalTime iso={p.invited_at} />
                  </p>
                ) : (
                  <InviteButton jobId={jobId} candidateId={p.candidate_id} name={p.full_name} />
                )}
              </li>
            ))}
          </ul>
        </div>
      </details>
    </Card>
  );
}
