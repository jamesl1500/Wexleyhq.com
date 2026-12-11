import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { z } from "zod";
import { AiBadge, Card, PageHeader, Skeleton, StageBadge, buttonClass } from "@/components/dashboard/ui";
import { parsedResumeSchema } from "@/lib/resume/schema";
import { requireRole } from "@/lib/dashboard/context";
import { describeEvent } from "@/lib/dashboard/events";
import { fileSize, formatDate, timeAgo } from "@/lib/dashboard/format";
import { canMoveCandidates, isAdmin, isStaff } from "@/lib/dashboard/permissions";
import { getApplication } from "@/lib/dashboard/queries";
import { safeExternalUrl } from "@/lib/dashboard/schemas";
import { Notes } from "./notes";
import { StageControl } from "./stage-control";

export const metadata = { title: "Candidate" };

export default function ApplicationPage({ params }: PageProps<"/dashboard/applications/[id]">) {
  return (
    <Suspense fallback={<ApplicationSkeleton />}>
      <Application params={params} />
    </Suspense>
  );
}

const LINK_LABELS: Record<string, string> = { linkedin: "LinkedIn", github: "GitHub", portfolio: "Portfolio" };

async function Application({ params }: { params: PageProps<"/dashboard/applications/[id]">["params"] }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // Members may open it; RLS only returns it to staff and assigned interviewers.
  const { user, org } = await requireRole("member", `/dashboard/applications/${id}`);
  const app = await getApplication(org.orgId, id);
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
  const staff = isStaff(org.role);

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
            {app.source ? ` via ${app.source}` : ""}
          </>
        }
        actions={
          canMoveCandidates(org.role) && <StageControl applicationId={app.id} currentStageId={app.stage_id} stages={app.stages} />
        }
      />

      {stage?.kind === "rejected" && app.rejected_reason && (
        <p className="-mt-4 mb-6 text-sm text-stone-600">
          <span className="font-medium">Rejection reason:</span> {app.rejected_reason}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-6">
          <Card className="p-5">
            <h2 className="text-sm font-semibold text-stone-950">Contact</h2>
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Detail label="Email" ai={prefilled.has("email")}>
                {candidate?.email && (
                  <a href={`mailto:${candidate.email}`} className="text-brand-700 hover:underline">
                    {candidate.email}
                  </a>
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
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-stone-950">Notes</h2>
            <Notes
              applicationId={app.id}
              notes={app.notes}
              currentUserId={user.id}
              canDeleteAny={isAdmin(org.role)}
              now={now.toISOString()}
            />
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-stone-950">Activity</h2>
            <ol className="mt-3 space-y-3 border-l border-stone-200 pl-4">
              {app.events.map((e) => (
                <li key={e.id} className="relative text-sm">
                  <span className="absolute top-1.5 -left-[1.3rem] size-2 rounded-full bg-stone-300" aria-hidden="true" />
                  <p className="text-stone-800">{describeEvent(e.type, e.payload as Record<string, unknown>)}</p>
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
