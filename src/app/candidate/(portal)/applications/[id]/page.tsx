import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cx } from "@/components/marketing/ui";
import { LocalTime } from "@/components/portal/local-time";
import { OrgBadge, ProgressTracker, StatusPill } from "@/components/portal/status";
import { FEEDBACK_AI_NOTE } from "@/lib/dashboard/rejection";
import { accentHex } from "@/lib/dashboard/settings";
import { EMPLOYMENT_LABELS, REMOTE_LABELS } from "@/lib/jobs/format";
import { STANDARD_FIELD_LABELS } from "@/lib/portal/labels";
import {
  STATUS_COPY,
  buildTimeline,
  canEdit,
  canRespond,
  canWithdraw,
  isClosed,
  promiseCopy,
  splitInterviews,
  type PortalDetail,
  type PortalInterview,
} from "@/lib/portal/model";
import { portalApplicationPath } from "@/lib/portal/paths";
import { getDeletionRequestedAt, getFutureRoles, getPortalApplication, getRejectionFeedback, getReplyPromises } from "@/lib/portal/queries";
import { FutureRoles } from "./future-roles";
import { InterviewResponse } from "./interview-response";
import { RequestDeletion } from "./request-deletion";
import { SlotPicker } from "./slot-picker";
import { WithdrawButton } from "./withdraw";

export const metadata: Metadata = { title: "Application" };

type Props = PageProps<"/candidate/applications/[id]">;

export default function ApplicationPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Application params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Application({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const app = await getPortalApplication(id);
  if (!app) notFound();
  const [deletionRequestedAt, promises, feedback, future] = await Promise.all([
    getDeletionRequestedAt(app.id),
    getReplyPromises(),
    app.status === "rejected" ? getRejectionFeedback(app.id) : null,
    getFutureRoles(app.id),
  ]);
  const reply = promiseCopy(promises.get(app.id), app.status, app.org.name);
  const editable = canEdit(app.status);
  const editHref = `${portalApplicationPath(app.id)}/edit`;

  const copy = STATUS_COPY[app.status];
  const { upcoming, past } = splitInterviews(app.interviews);
  const timeline = buildTimeline(app.events);
  const meta = [
    app.job.location,
    app.job.remote_type ? REMOTE_LABELS[app.job.remote_type] : null,
    app.job.employment_type ? EMPLOYMENT_LABELS[app.job.employment_type] : null,
  ].filter(Boolean);

  return (
    <div style={{ "--accent": accentHex(app.org.accent) } as React.CSSProperties} className="animate-fade-up">
      <Link href="/candidate" className="text-sm font-medium text-stone-500 hover:text-stone-900">
        ← All applications
      </Link>

      <header className="mt-6 flex items-start gap-4">
        <OrgBadge name={app.org.name} className="size-12 text-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-stone-600">{app.org.name}</p>
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-stone-950">{app.job.title}</h1>
          {meta.length > 0 && <p className="mt-1 text-sm text-stone-500">{meta.join(" · ")}</p>}
        </div>
      </header>

      {query.saved === "1" && (
        <p role="status" className="mt-6 rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          Your changes are saved. The hiring team at {app.org.name} can see them.
        </p>
      )}

      <section aria-labelledby="status-heading" className="mt-8 rounded-xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="status-heading" className="text-sm font-semibold text-stone-500">
            Status
          </h2>
          <StatusPill status={app.status} />
        </div>
        <p className="mt-3 text-stone-800">{copy.body}</p>
        {reply && <p className={cx("mt-2 text-sm font-medium", reply.late ? "text-amber-800" : "text-stone-950")}>{reply.text}.</p>}
        <div className="mt-5">
          <ProgressTracker status={app.status} />
        </div>
        <p className="mt-5 text-xs text-stone-500">
          Applied <LocalTime iso={app.applied_at} style="date" />
          {app.withdrawn_at && (
            <>
              {" "}
              · Withdrawn <LocalTime iso={app.withdrawn_at} style="date" />
            </>
          )}
        </p>
      </section>

      {feedback && (
        <section aria-labelledby="feedback-heading" className="mt-8 rounded-xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
          <h2 id="feedback-heading" className="font-semibold text-stone-950">
            Feedback from your interviews
          </h2>
          <p className="mt-2 leading-7 break-words whitespace-pre-line text-stone-800">{feedback.feedback}</p>
          {feedback.ai_drafted && <p className="mt-3 text-xs text-stone-500">{FEEDBACK_AI_NOTE}</p>}
        </section>
      )}

      {(future.offered || future.open_until) && !deletionRequestedAt && (
        <FutureRoles applicationId={app.id} orgName={app.org.name} openUntil={future.open_until} />
      )}

      {app.slot_offers.length > 0 && !isClosed(app.status) && (
        <section aria-labelledby="pick-heading" className="mt-8">
          <h2 id="pick-heading" className="text-sm font-semibold text-stone-500">
            Choose {app.slot_offers.length === 1 ? "an interview time" : "interview times"}
          </h2>
          <ul className="mt-3 space-y-3">
            {app.slot_offers.map((offer) => (
              <li key={offer.id}>
                <SlotPicker offer={offer} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {upcoming.length > 0 && (
        <section aria-labelledby="upcoming-heading" className="mt-8">
          <h2 id="upcoming-heading" className="text-sm font-semibold text-stone-500">
            Upcoming {upcoming.length === 1 ? "interview" : "interviews"}
          </h2>
          <ul className="mt-3 space-y-3">
            {upcoming.map((iv) => (
              <li key={iv.id}>
                <InterviewCard applicationId={app.id} interview={iv} status={app.status} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <section aria-labelledby="past-heading" className="mt-8">
          <h2 id="past-heading" className="text-sm font-semibold text-stone-500">
            Past interviews
          </h2>
          <ul className="mt-3 divide-y divide-stone-100 rounded-xl bg-white text-sm ring-1 ring-stone-200">
            {past.map((iv) => (
              <li key={iv.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <span className="font-medium text-stone-800">{iv.title}</span>
                <LocalTime iso={iv.scheduled_at} style="date" className="text-stone-500" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {timeline.length > 0 && (
        <section aria-labelledby="history-heading" className="mt-8">
          <h2 id="history-heading" className="text-sm font-semibold text-stone-500">
            History
          </h2>
          <ol className="mt-3 space-y-3 border-l border-stone-200 pl-5">
            {timeline.map((item, i) => (
              <li key={`${item.at}-${i}`} className="relative text-sm">
                <span
                  className={cx(
                    "absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full ring-4 ring-stone-50",
                    i === 0 ? "bg-(--accent)" : "bg-stone-300",
                  )}
                  aria-hidden="true"
                />
                <span className="text-stone-800">{item.text}</span>
                <LocalTime iso={item.at} style="date" className="ml-2 text-stone-400" />
              </li>
            ))}
          </ol>
        </section>
      )}

      <SubmittedDetails app={app} editHref={editable ? editHref : null} />

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-6 text-sm">
        {app.job.open ? (
          <Link href={`/jobs/${app.org.slug}/${app.job.slug}`} className="font-medium text-stone-700 hover:text-stone-950">
            View the job posting →
          </Link>
        ) : (
          <span className="text-stone-500">This job is no longer posted.</span>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {editable && (
            <Link
              href={editHref}
              className="inline-flex h-9 items-center rounded-lg bg-white px-3.5 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
            >
              Edit application
            </Link>
          )}
          {canWithdraw(app.status) && <WithdrawButton applicationId={app.id} orgName={app.org.name} jobTitle={app.job.title} />}
        </div>
      </div>

      <div className="mt-6 text-xs leading-5 text-stone-500">
        {deletionRequestedAt ? (
          <p role="status">
            You asked {app.org.name} to delete your data on <LocalTime iso={deletionRequestedAt} style="date" />. They&apos;ll handle
            it from here.
          </p>
        ) : (
          <RequestDeletion applicationId={app.id} orgName={app.org.name} />
        )}
      </div>
    </div>
  );
}

function InterviewCard({ applicationId, interview: iv, status }: { applicationId: string; interview: PortalInterview; status: PortalDetail["status"] }) {
  const panel = iv.panel.length > 1 ? `${iv.panel.slice(0, -1).join(", ")} and ${iv.panel.at(-1)}` : iv.panel[0];
  return (
    <article className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-stone-950">{iv.title}</h3>
          <p className="mt-1 text-sm text-stone-700">
            <LocalTime iso={iv.scheduled_at} style="weekday-date" />
            {" at "}
            <LocalTime iso={iv.scheduled_at} style="time" />
            <span className="text-stone-400"> · {iv.duration_minutes} min</span>
          </p>
          {panel && <p className="mt-0.5 text-sm text-stone-500">With {panel}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {iv.meeting_url && /^https?:\/\//i.test(iv.meeting_url) && (
            <a
              href={iv.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center rounded-lg bg-white px-3.5 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
            >
              Join meeting ↗
            </a>
          )}
          <a
            href={`/candidate/applications/${applicationId}/calendar/${iv.id}`}
            download
            className="inline-flex h-9 items-center rounded-lg bg-white px-3.5 text-sm font-medium text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
          >
            Add to calendar
          </a>
        </div>
      </div>
      {canRespond(iv, status) && (
        <div className="mt-4">
          <InterviewResponse interviewId={iv.id} response={iv.candidate_response} note={iv.candidate_note} />
        </div>
      )}
    </article>
  );
}

function SubmittedDetails({ app, editHref }: { app: PortalDetail; editHref: string | null }) {
  const s = app.submitted;
  const fields: [string, string][] = [
    [STANDARD_FIELD_LABELS.full_name, s.full_name],
    [STANDARD_FIELD_LABELS.email, s.email],
    ...(s.phone ? [[STANDARD_FIELD_LABELS.phone, s.phone] as [string, string]] : []),
    ...(s.location ? [[STANDARD_FIELD_LABELS.location, s.location] as [string, string]] : []),
    ...Object.entries(s.links).map(([k, v]) => [STANDARD_FIELD_LABELS[`${k}_url`] ?? k, v] as [string, string]),
    ...(s.resume_file_name ? [["Resume", s.resume_file_name] as [string, string]] : []),
  ];
  const answers = app.job.questions
    .map((q) => [q.label, s.answers[q.id]] as const)
    .filter((entry): entry is readonly [string, string | number] => typeof entry[1] === "string" || typeof entry[1] === "number")
    .map(([label, value]) => [label, value === "yes" ? "Yes" : value === "no" ? "No" : String(value)] as [string, string]);

  return (
    <details className="group mt-8 rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-stone-800">
        What you sent
        <span aria-hidden="true" className="text-stone-400 transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <dl className="grid gap-x-6 gap-y-4 border-t border-stone-100 px-5 py-5 text-sm sm:grid-cols-[10rem_1fr]">
        {[...fields, ...answers].map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-stone-500">{label}</dt>
            <dd className="break-words whitespace-pre-line text-stone-900">{value}</dd>
          </div>
        ))}
      </dl>
      {editHref ? (
        <p className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 px-5 py-3 text-xs text-stone-500">
          You can update your details and answers while this application is open.
          <Link href={editHref} className="text-sm font-medium text-stone-800 hover:text-stone-950">
            Edit →
          </Link>
        </p>
      ) : (
        <p className="border-t border-stone-100 px-5 py-3 text-xs text-stone-500">
          This application is closed. To correct something, reply to an email from {app.org.name}.
        </p>
      )}
    </details>
  );
}

function DetailSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="h-4 w-32 animate-pulse rounded bg-stone-200/70" />
      <div className="mt-6 flex gap-4">
        <div className="size-12 animate-pulse rounded-lg bg-stone-200/70" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 animate-pulse rounded bg-stone-200/70" />
          <div className="h-7 w-64 animate-pulse rounded bg-stone-200/70" />
        </div>
      </div>
      <div className="mt-8 h-44 animate-pulse rounded-xl bg-white ring-1 ring-stone-200" />
      <div className="mt-8 h-32 animate-pulse rounded-xl bg-white ring-1 ring-stone-200" />
    </div>
  );
}
