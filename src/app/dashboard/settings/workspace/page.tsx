import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TypedConfirm } from "@/components/dashboard/typed-confirm";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { appOrigin } from "@/lib/auth/create-invites";
import { requireRole } from "@/lib/dashboard/context";
import { getOrgSettings, getResponseRecord } from "@/lib/dashboard/queries";
import { deleteWorkspace } from "../../actions/deletion";
import { BrandingImages } from "./branding-images";
import { WorkspaceForm } from "./workspace-form";

export const metadata = { title: "Workspace settings" };

export default function WorkspaceSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[32rem] rounded-xl" />}>
      <Workspace />
    </Suspense>
  );
}

async function Workspace() {
  const { org } = await requireRole("admin", "/dashboard/settings/workspace");
  const [settings, record] = await Promise.all([getOrgSettings(org.orgId), getResponseRecord(org.orgId)]);
  if (!settings) notFound();
  const careersUrl = `${await appOrigin()}/jobs/${settings.slug}`;

  return (
    <div className="space-y-6">
      <WorkspaceForm
        record={record}
        defaults={{
          name: settings.name,
          website: settings.branding.website ?? "",
          intro: settings.branding.intro,
          accent: settings.branding.accent,
          showSalary: settings.settings.showSalary,
          showResponseRecord: settings.settings.showResponseRecord,
          defaultInterviewMinutes: String(settings.settings.defaultInterviewMinutes),
          rejectionMessage: settings.settings.rejectionMessage,
        }}
      />
      <BrandingImages
        orgName={settings.name}
        accent={settings.branding.accent}
        logoUrl={settings.branding.logoUrl}
        coverUrl={settings.branding.coverUrl}
      />
      <Card className="max-w-2xl animate-fade-up p-6 [animation-delay:120ms]">
        <h2 className="text-sm font-semibold text-stone-950">Careers page address</h2>
        <p className="mt-1 text-sm text-stone-600">Every open job is listed here automatically.</p>
        <Link
          href={`/jobs/${settings.slug}`}
          target="_blank"
          className="mt-3 inline-block font-mono text-sm break-all text-brand-700 hover:underline"
        >
          {careersUrl} ↗
        </Link>
        <p className="mt-3 text-xs text-stone-500">To change this address, contact support so existing links can be redirected.</p>
      </Card>
      {org.role === "owner" && (
        <Card className="max-w-2xl animate-fade-up p-6 [animation-delay:180ms]">
          <h2 id="delete" className="scroll-mt-24 text-sm font-semibold text-stone-950">
            Delete workspace
          </h2>
          <p className="mt-1 text-sm text-stone-600">Permanently erase {org.orgName} and everything in it, for the whole team.</p>
          <TypedConfirm
            className="mt-4"
            label="Delete workspace"
            pendingLabel="Deleting…"
            title={`Delete ${org.orgName}?`}
            description="This can't be undone."
            phrase={org.orgName}
            action={deleteWorkspace.bind(null, org.orgId)}
          >
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Every job, candidate, resume, note, interview and scorecard is deleted, and your careers page goes offline.</li>
              <li>Teammates lose access right away. Nobody is emailed, including candidates with upcoming interviews.</li>
              <li>A paid plan is cancelled now, and unused time isn&apos;t refunded automatically.</li>
              <li>Your own account stays, so you can start a new workspace or delete your account too.</li>
            </ul>
            <p>Save what you need first: select candidates on the Candidates page to export their details, and download resumes from each one. Notes and scorecards can&apos;t be exported.</p>
          </TypedConfirm>
        </Card>
      )}
    </div>
  );
}
