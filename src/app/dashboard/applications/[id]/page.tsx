import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { z } from "zod";
import { AiBadge, Card, PageHeader, ReplyBadge, Skeleton, StageBadge, buttonClass } from "@/components/dashboard/ui";
import { LocalTime } from "@/components/dashboard/motion";
import { TypedConfirm } from "@/components/dashboard/typed-confirm";
import { cx } from "@/components/marketing/ui";
import { parsedResumeSchema } from "@/lib/resume/schema";
import { requireRole } from "@/lib/dashboard/context";
import { describeEvent } from "@/lib/dashboard/events";
import { firstNameOf, rejectionCategoryLabel } from "@/lib/dashboard/rejection";
import { ratedCriteria } from "@/lib/dashboard/feedback";
import { fileSize, formatDate, timeAgo } from "@/lib/dashboard/format";
import { canMoveCandidates, isAdmin, isStaff } from "@/lib/dashboard/permissions";
import { replyDate, replyDue } from "@/lib/replies";
import { sourceLabel } from "@/lib/apply/source";
import { getApplication, getOrgPlan, getOrgSettings, getTeamOptions } from "@/lib/dashboard/queries";
import { planIncludes } from "@/lib/billing/plans";
import { safeExternalUrl } from "@/lib/dashboard/schemas";
import { deleteCandidate } from "../../actions/deletion";
import { CandidateUpdate } from "./candidate-update";
import { CandidateNav, CopyButton } from "./candidate-nav";
import { InterviewsPanel } from "./interviews";
import { Notes } from "./notes";
import { StageControl } from "./stage-control";

export const metadata = { title: "Candidate" };
/** Drafting feedback from the reject dialog can take a while. */
export const maxDuration = 60;

export default function ApplicationPage({ params }: PageProps<"/dashboard/applications/[id]">) {
  return (
    <Suspense fallback={<ApplicationSkeleton />}>
      <Application params={params} />
    </Suspense>
  );
}

const EVENT_DOT: Record<string, string> = {
  "application.submitted": "bg-sky-400",
  stage_changed: "bg-brand-500",
  "interview.scheduled": "bg-violet-500",
  "interview.cancelled": "bg-stone-400",
  "interview.slots_offered": "bg-violet-300",
  "scorecard.submitted": "bg-emerald-500",
  "interview.response": "bg-amber-400",
  "application.withdrawn": "bg-stone-500",
  "application.updated": "bg-sky-300",
  "candidate.deletion_requested": "bg-rose-400",
  "candidate.update_sent": "bg-teal-500",
  "candidate.second_look": "bg-teal-500",
};

const LINK_LABELS: Record<string, string> = { linkedin: "LinkedIn", github: "GitHub", portfolio: "Portfolio" };

async function Application({ params }: { params: PageProps<"/dashboard/applications/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // Members may open it; RLS only returns it to staff and assigned interviewers.
  const { user, org } = await requireRole("member", `/dashboard/applications/${id}`);
  const staff = isStaff(org.role);
  const [app, team, settings] = await Promise.all([
    getApplication(org.orgId, id),
    staff ? getTeamOptions(org.orgId) : Promise.resolve([]),
    staff ? getOrgSettings(org.orgId) : Promise.resolve(null),
  ]);
  if (!app) notFound();

  const candidate = app.candidates;
  const stage = app.stages.find((s) => s.id === app.stage_id);
  const prefilled = new Set(app.ai_prefilled_fields);
  const answers = (app.answers ?? {}) as Record<string, unknown>;
  const links = Object.entries((candidate?.links ?? {}) as Record<string, unknown>)
    .map(([key, value]) => ({ key, url: safeExternalUrl(value) }))
    .filter((l): l is { key: string; url: string } => l.url !== null);
  const resume = app.resumes;
  const parsed = resume?.parsed ? parsedResumeSchema.partial().safeParse(resume.parsed) : null;
  const profile = parsed?.success ? parsed.data : null;
  const now = new Date();
  const clock = app.application_replies;
  const reply = replyDue(clock, { kind: stage?.kind, withdrawn: Boolean(app.withdrawn_at) }, now);
  const upcoming = app.interviews.some((i) => i.scheduled_at && new Date(i.scheduled_at) > now);

  return (
    <>
      <PageHeader
        back={app.job ? { href: staff ? `/dashboard/jobs/${app.job.id}` : "/dashboard", label: app.job.title } : undefined}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {candidate?.full_name ?? "Unknown candidate"}
            {stage && <StageBadge name={stage.name} kind={stage.kind} />}
          </span>
        }
        description={
          <>
            Applied for <span className="font-medium text-stone-800">{app.job?.title}</span> {timeAgo(app.created_at, now)}
            {app.source ? ` via ${sourceLabel(app.source)}` : ""}
          </>
        }
        actions={
          <div className="flex flex-wrap items-start gap-3">
            {canMoveCandidates(org.role) && (
              <StageControl
                applicationId={app.id}
                candidateName={candidate?.full_name ?? null}
                currentStageId={app.stage_id}
                stages={app.stages}
                rated={ratedCriteria(app.interviews.flatMap((i) => i.scorecards))}
                preview={
                  settings && app.job
                    ? {
                        message: settings.settings.rejectionMessage,
                        company: settings.name,
                        jobTitle: app.job.title,
                        firstName: firstNameOf(candidate?.full_name),
                      }
                    : null
                }
              />
            )}
            {staff && (
              <CandidateNav
                previous={app.previous ? { id: app.previous.id, name: app.previous.candidates?.full_name ?? "Candidate" } : null}
                next={app.next ? { id: app.next.id, name: app.next.candidates?.full_name ?? "Candidate" } : null}
              />
            )}
          </div>
        }
      />

      {app.withdrawn_at && (
        <div role="status" className="-mt-2 mb-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
          <span className="font-medium">
            {app.candidates?.full_name ?? "The candidate"} withdrew on <LocalTime iso={app.withdrawn_at} />.
          </span>
          {app.withdrawn_reason && <span className="mt-1 block whitespace-pre-line">“{app.withdrawn_reason}”</span>}
        </div>
      )}

      {candidate?.deletion_requested_at && (
        <div role="status" className="-mt-2 mb-6 rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-200">
          <span className="font-medium">
            {candidate.full_name} asked you to delete their data on <LocalTime iso={candidate.deletion_requested_at} />.
          </span>
          <span className="mt-1 block">
            Check which hiring records you have to keep by law, then{" "}
            {isAdmin(org.role) ? (
              <a href="#delete-candidate" className="font-medium underline underline-offset-2">
                delete them below
              </a>
            ) : (
              "ask an admin to delete them"
            )}
            .
          </span>
        </div>
      )}

      {stage?.kind === "rejected" && (app.rejected_reason || app.rejection_category || app.rejection_email) && (
        <div className="-mt-4 mb-6 space-y-1 text-sm text-stone-600">
          {(app.rejection_category || app.rejected_reason) && (
            <p>
              <span className="font-medium">Rejection reason:</span>{" "}
              {[rejectionCategoryLabel(app.rejection_category), app.rejected_reason].filter(Boolean).join(". ")}
            </p>
          )}
          {app.rejection_email && app.rejection_visible_at && (
            <p>
              {new Date(app.rejection_visible_at) > now ? (
                <>
                  Rejection email scheduled for <LocalTime iso={app.rejection_visible_at} />. Moving them to another stage before
                  then cancels it.
                </>
              ) : (
                <>
                  Rejection email due <LocalTime iso={app.rejection_visible_at} />.
                </>
              )}
            </p>
          )}
          {app.rejection_feedback && (
            <details>
              <summary className="cursor-pointer font-medium">
                Feedback in the email{app.rejection_feedback_ai ? " (drafted with AI, approved by your team)" : ""}
              </summary>
              <p className="mt-1 max-w-prose break-words whitespace-pre-line text-stone-800">{app.rejection_feedback}</p>
            </details>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Card className="animate-fade-up p-5">
            <h2 className="text-sm font-semibold text-stone-950">Contact</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Detail label="Email" ai={prefilled.has("email")}>
                {candidate?.email && (
                  <span className="inline-flex max-w-full items-center">
                    <a href={`mailto:${candidate.email}`} className="truncate text-brand-700 hover:underline">
                      {candidate.email}
                    </a>
                    <CopyButton value={candidate.email} label="Copy email" />
                  </span>
                )}
              </Detail>
              <Detail label="Phone" ai={prefilled.has("phone")}>
                {candidate?.phone && (
                  <a href={`tel:${candidate.phone.replace(/[^\d+]/g, "")}`} className="text-brand-700 hover:underline">
                    {candidate.phone}
                  </a>
                )}
              </Detail>
              <Detail label="Location" ai={prefilled.has("location")}>
                {candidate?.location}
              </Detail>
              <Detail label="Links">
                {links.length > 0 && (
                  <span className="flex flex-wrap gap-x-3">
                    {links.map((l) => (
                      <a
                        key={l.key}
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="text-brand-700 hover:underline"
                      >
                        {LINK_LABELS[l.key] ?? l.key} ↗
                      </a>
                    ))}
                  </span>
                )}
              </Detail>
            </dl>
          </Card>

          {staff && (
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-stone-950">Resume</h2>
                {resume && (
                  <a href={`/dashboard/applications/${app.id}/resume`} className={buttonClass.secondary} target="_blank" rel="noopener">
                    Open {resume.file_name.split(".").pop()?.toUpperCase()} · {fileSize(resume.size_bytes)}
                  </a>
                )}
              </div>
              {!resume ? (
                <p className="mt-3 text-sm text-stone-500">No resume was uploaded.</p>
              ) : profile ? (
                <div className="mt-4 space-y-4 text-sm">
                  {(profile.headline || profile.total_years_experience != null) && (
                    <p className="font-medium text-stone-900">
                      {profile.headline}
                      {profile.total_years_experience != null && (
                        <span className="font-normal text-stone-500"> · {profile.total_years_experience} years experience</span>
                      )}
                    </p>
                  )}
                  {profile.summary && <p className="leading-6 text-stone-700">{profile.summary}</p>}
                  {profile.work_history && profile.work_history.length > 0 && (
                    <ul className="space-y-2">
                      {profile.work_history.slice(0, 4).map((w, i) => (
                        <li key={i}>
                          <span className="font-medium text-stone-900">{w.title}</span>
                          <span className="text-stone-600"> at {w.company}</span>
                          <span className="text-stone-400">
                            {" "}
                            · {w.start_date ?? "?"}–{w.is_current ? "present" : (w.end_date ?? "?")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {profile.skills && profile.skills.length > 0 && (
                    <ul className="flex flex-wrap gap-1.5">
                      {profile.skills.slice(0, 20).map((s) => (
                        <li key={s} className="rounded-md bg-stone-100 px-2 py-0.5 text-xs text-stone-700">
                          {s}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="flex items-center gap-1.5 text-xs text-stone-500">
                    <AiBadge title="Summarized from the resume by AI" /> Summary extracted from the resume. Open the file for the full
                    detail.
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-stone-500">
                  {resume.parse_status === "failed" ? "We couldn't read this file automatically." : "Open the file to review it."}
                </p>
              )}
            </Card>
          )}

          {app.job && app.job.form.questions.length > 0 && (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-stone-950">Answers</h2>
              <dl className="mt-3 space-y-4 text-sm">
                {app.job.form.questions.map((q) => {
                  const value = answers[q.id];
                  return (
                    <div key={q.id}>
                      <dt className="flex items-center gap-2 text-stone-500">
                        {q.label}
                        {prefilled.has(`q:${q.id}`) && <AiBadge />}
                      </dt>
                      <dd className="mt-0.5 break-words whitespace-pre-line text-stone-900">
                        {value === undefined || value === null || value === "" ? (
                          <span className="text-stone-400">No answer</span>
                        ) : (
                          String(value)
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {staff && !app.withdrawn_at && (
            <Card className="animate-fade-up p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-stone-950">Reply to candidate</h2>
                {reply && <ReplyBadge reply={reply} />}
              </div>
              <p className="mt-1 text-sm text-stone-600">
                {clock?.first_reply_at ? (
                  <>
                    First heard back on <LocalTime iso={clock.first_reply_at} />.
                  </>
                ) : stage?.kind === "rejected" ? (
                  app.rejection_email ? (
                    "Their rejection email will be their reply."
                  ) : (
                    "Rejected without an email, so they haven't heard back. To tell them, move them to another stage and reject them again with an email."
                  )
                ) : reply ? (
                  `They were promised a reply by ${replyDate(reply.dueAt)}. An interview invite, a rejection email or an update counts.`
                ) : (
                  "Keep them posted while you decide."
                )}
              </p>
              {stage?.kind !== "rejected" && (
                <CandidateUpdate applicationId={app.id} candidateName={candidate?.full_name ?? "the candidate"} urgent={reply?.tone === "overdue" || reply?.tone === "soon"} />
              )}
            </Card>
          )}

          <Card className="animate-fade-up p-5">
            <InterviewsPanel
              applicationId={app.id}
              candidateName={candidate?.full_name ?? "this candidate"}
              interviews={app.interviews}
              team={team}
              canSchedule={staff}
              currentUserId={user.id}
              now={now.toISOString()}
              defaultDuration={settings?.settings.defaultInterviewMinutes}
              scorecardsEnabled={planIncludes(settings?.plan ?? (await getOrgPlan(org.orgId)), "scorecards")}
            />
          </Card>

          <Card className="animate-fade-up p-5 [animation-delay:60ms]">
            <h2 className="mb-3 text-sm font-semibold text-stone-950">Notes</h2>
            <Notes
              applicationId={app.id}
              notes={app.notes}
              currentUserId={user.id}
              canDeleteAny={isAdmin(org.role)}
              now={now.toISOString()}
            />
          </Card>

          <Card className="animate-fade-up p-5 [animation-delay:120ms]">
            <h2 className="text-sm font-semibold text-stone-950">Activity</h2>
            <ol className="stagger mt-3 space-y-3 border-l border-stone-200 pl-4">
              {app.events.map((e, i) => (
                <li key={e.id} className="relative animate-fade-up text-sm" style={{ "--i": Math.min(i, 12) } as CSSProperties}>
                  <span
                    className={cx("absolute top-1.5 -left-[1.3rem] size-2 rounded-full ring-2 ring-white", EVENT_DOT[e.type] ?? "bg-stone-300")}
                    aria-hidden="true"
                  />
                  <p className="break-words whitespace-pre-line text-stone-800">{describeEvent(e.type, e.payload as Record<string, unknown>)}</p>
                  <p className="text-xs text-stone-500">
                    {e.actorName ?? "Candidate"} · {formatDate(e.created_at, now)}
                  </p>
                </li>
              ))}
              {app.events.length === 0 && <li className="text-sm text-stone-500">No activity yet.</li>}
            </ol>
          </Card>

          {app.otherApplications.length > 0 && (
            <Card className="p-5">
              <h2 className="text-sm font-semibold text-stone-950">Other applications</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {app.otherApplications.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2">
                    <Link href={`/dashboard/applications/${o.id}`} className="truncate text-brand-700 hover:underline">
                      {o.jobs?.title ?? "Job"}
                    </Link>
                    {o.pipeline_stages && <StageBadge name={o.pipeline_stages.name} kind={o.pipeline_stages.kind} />}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {isAdmin(org.role) && candidate && (
            <Card className="p-5">
              <h2 id="delete-candidate" className="scroll-mt-24 text-sm font-semibold text-stone-950">
                Delete candidate
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Erase this person from {org.orgName}, including every job they applied to here.
              </p>
              <TypedConfirm
                className="mt-4"
                label="Delete candidate"
                pendingLabel="Deleting…"
                title={`Delete ${candidate.full_name}?`}
                description="This can't be undone."
                phrase={candidate.full_name}
                action={deleteCandidate.bind(null, candidate.id)}
              >
                <p>
                  This deletes their details, resume, answers, notes, interviews, scorecards and history
                  {app.otherApplications.length > 0 && ` for all ${app.otherApplications.length + 1} of their applications`}. They
                  aren&apos;t told, and they drop out of your reports.
                </p>
                {upcoming && (
                  <p className="font-medium text-stone-900">
                    They have an upcoming interview. Cancel it first if you want everyone to get a cancellation email.
                  </p>
                )}
              </TypedConfirm>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Detail({ label, ai, children }: { label: string; ai?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-2 text-stone-500">
        {label}
        {ai && <AiBadge />}
      </dt>
      <dd className="mt-0.5 truncate text-stone-900">{children || <span className="text-stone-400">—</span>}</dd>
    </div>
  );
}

function ApplicationSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading candidate">
      <Skeleton className="h-8 w-72" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full" />
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}
