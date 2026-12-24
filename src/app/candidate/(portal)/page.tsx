import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { cx } from "@/components/marketing/ui";
import { LocalTime } from "@/components/portal/local-time";
import { OrgBadge, ProgressTracker, StatusPill } from "@/components/portal/status";
import { getCurrentUser } from "@/lib/auth/session";
import { accentHex } from "@/lib/dashboard/settings";
import { REMOTE_LABELS } from "@/lib/jobs/format";
import { isClosed, promiseCopy, type PortalSummary, type ReplyPromise } from "@/lib/portal/model";
import { PORTAL_SIGN_IN, portalApplicationPath } from "@/lib/portal/paths";
import { getPortalApplications, getReplyPromises } from "@/lib/portal/queries";

export default function PortalHome() {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <Applications />
    </Suspense>
  );
}

async function Applications() {
  const user = await getCurrentUser();
  if (!user) redirect(PORTAL_SIGN_IN);
  const [applications, promises] = await Promise.all([getPortalApplications(), getReplyPromises()]);

  const active = applications.filter((a) => !isClosed(a.status));
  const closed = applications.filter((a) => isClosed(a.status));
  const upcoming = active.filter((a) => a.next_interview).length;

  return (
    <div className="animate-fade-up">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Your applications</h1>
      <p className="mt-1 text-stone-600">
        {applications.length === 0
          ? "Applications you send with this email will show up here."
          : `${active.length} in progress${upcoming ? `, ${upcoming} with an interview coming up` : ""}.`}
      </p>

      {applications.length === 0 ? (
        <EmptyState email={user.email} />
      ) : (
        <>
          {active.length > 0 && <Section title="In progress" items={active} promises={promises} />}
          {closed.length > 0 && <Section title="Closed" items={closed} promises={promises} muted />}
        </>
      )}
    </div>
  );
}

function Section({
  title,
  items,
  promises,
  muted = false,
}: {
  title: string;
  items: PortalSummary[];
  promises: Map<string, ReplyPromise>;
  muted?: boolean;
}) {
  return (
    <section className="mt-10" aria-labelledby={`section-${title}`}>
      <h2 id={`section-${title}`} className="text-sm font-semibold text-stone-500">
        {title}
      </h2>
      <ul className="stagger mt-3 space-y-3">
        {items.map((a) => (
          <li key={a.id} className="animate-fade-up">
            <ApplicationCard application={a} promise={promises.get(a.id)} muted={muted} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ApplicationCard({ application: a, promise, muted }: { application: PortalSummary; promise?: ReplyPromise; muted: boolean }) {
  const reply = promiseCopy(promise, a.status, a.org.name);
  const meta = [a.job.location, a.job.remote_type ? REMOTE_LABELS[a.job.remote_type] : null].filter(Boolean).join(" · ");
  return (
    <Link
      href={portalApplicationPath(a.id)}
      style={{ "--accent": accentHex(a.org.accent) } as React.CSSProperties}
      className={cx(
        "group block rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-stone-300",
        muted && "opacity-80",
      )}
    >
      <div className="flex items-start gap-4">
        <OrgBadge name={a.org.name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <p className="truncate font-semibold text-stone-950 group-hover:text-(--accent)">{a.job.title}</p>
              <p className="truncate text-sm text-stone-600">
                {a.org.name}
                {meta && <span className="text-stone-400"> · {meta}</span>}
              </p>
            </div>
            <StatusPill status={a.status} />
          </div>

          {!isClosed(a.status) && (
            <div className="mt-4">
              <ProgressTracker status={a.status} compact />
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
            <span>
              Applied <LocalTime iso={a.applied_at} style="date" />
            </span>
            {reply && <span className={reply.late ? "font-medium text-amber-800" : "font-medium text-stone-800"}>{reply.text}</span>}
            {a.next_interview && (
              <span className="inline-flex items-center gap-1.5 font-medium text-stone-800">
                <span className="size-1.5 rounded-full bg-(--accent)" aria-hidden="true" />
                {a.next_interview.title}: <LocalTime iso={a.next_interview.scheduled_at} />
                {!a.next_interview.candidate_response && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Please confirm</span>
                )}
              </span>
            )}
            {a.times_to_pick > 0 && (
              <span className="inline-flex items-center gap-1.5 font-medium text-stone-800">
                <span className="size-1.5 rounded-full bg-(--accent)" aria-hidden="true" />
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                  Choose an interview time
                </span>
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

function EmptyState({ email }: { email: string }) {
  return (
    <div className="mt-8 rounded-xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
      <p className="font-medium text-stone-900">No applications for {email} yet</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-600">
        We show applications sent with the email you signed in with. If you applied with a different address, sign out
        and sign in with that one.
      </p>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="h-8 w-56 animate-pulse rounded bg-stone-200/70" />
      <div className="mt-3 h-4 w-72 animate-pulse rounded bg-stone-200/70" />
      <div className="mt-10 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-white ring-1 ring-stone-200" />
        ))}
      </div>
    </div>
  );
}
