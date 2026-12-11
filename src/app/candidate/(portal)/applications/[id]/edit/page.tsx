import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { OrgBadge } from "@/components/portal/status";
import { accentHex } from "@/lib/dashboard/settings";
import { canEdit } from "@/lib/portal/model";
import { portalApplicationPath } from "@/lib/portal/paths";
import { getPortalApplication } from "@/lib/portal/queries";
import { EditApplicationForm, type EditValues } from "./edit-form";

export const metadata: Metadata = { title: "Edit application" };

export default function EditApplicationPage({ params }: PageProps<"/candidate/applications/[id]/edit">) {
  return (
    <Suspense fallback={<EditSkeleton />}>
      <EditApplication params={params} />
    </Suspense>
  );
}

async function EditApplication({ params }: { params: PageProps<"/candidate/applications/[id]/edit">["params"] }) {
  const { id } = await params;
  const app = await getPortalApplication(id);
  if (!app) notFound();

  const back = portalApplicationPath(app.id);
  const s = app.submitted;
  const initial: EditValues = {
    fields: {
      full_name: s.full_name,
      phone: s.phone ?? "",
      location: s.location ?? "",
      linkedin_url: s.links.linkedin ?? "",
      github_url: s.links.github ?? "",
      portfolio_url: s.links.portfolio ?? "",
    },
    answers: Object.fromEntries(
      app.job.questions.map((q) => {
        const v = s.answers[q.id];
        return [q.id, typeof v === "string" || typeof v === "number" ? String(v) : ""];
      }),
    ),
  };

  return (
    <div style={{ "--accent": accentHex(app.org.accent) } as React.CSSProperties} className="animate-fade-up">
      <Link href={back} className="text-sm font-medium text-stone-500 hover:text-stone-900">
        ← Back to application
      </Link>

      <header className="mt-6 flex items-start gap-4">
        <OrgBadge name={app.org.name} className="size-12 text-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-stone-600">
            {app.org.name} · {app.job.title}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-stone-950">Edit your application</h1>
        </div>
      </header>

      {canEdit(app.status) ? (
        <EditApplicationForm
          applicationId={app.id}
          orgName={app.org.name}
          email={s.email}
          resumeFileName={s.resume_file_name}
          questions={app.job.questions}
          initial={initial}
          cancelHref={back}
        />
      ) : (
        <div className="mt-8 rounded-xl bg-white p-6 text-stone-800 shadow-sm ring-1 ring-stone-200">
          <p>
            {app.status === "withdrawn"
              ? "You withdrew this application, so it can't be changed."
              : "This application is closed, so it can't be changed."}
          </p>
          <Link href={back} className="mt-4 inline-block text-sm font-medium text-stone-700 hover:text-stone-950">
            Back to application →
          </Link>
        </div>
      )}
    </div>
  );
}

function EditSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="h-4 w-36 animate-pulse rounded bg-stone-200/70" />
      <div className="mt-6 flex gap-4">
        <div className="size-12 animate-pulse rounded-lg bg-stone-200/70" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-40 animate-pulse rounded bg-stone-200/70" />
          <div className="h-7 w-56 animate-pulse rounded bg-stone-200/70" />
        </div>
      </div>
      <div className="mt-8 h-96 animate-pulse rounded-xl bg-white ring-1 ring-stone-200" />
    </div>
  );
}
