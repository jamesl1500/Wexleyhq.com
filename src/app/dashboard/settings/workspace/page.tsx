import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { appOrigin } from "@/lib/auth/create-invites";
import { requireRole } from "@/lib/dashboard/context";
import { getOrgSettings } from "@/lib/dashboard/queries";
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
  const settings = await getOrgSettings(org.orgId);
  if (!settings) notFound();
  const careersUrl = `${await appOrigin()}/jobs/${settings.slug}`;

  return (
    <div className="space-y-6">
      <WorkspaceForm
        defaults={{
          name: settings.name,
          website: settings.branding.website ?? "",
          intro: settings.branding.intro,
          accent: settings.branding.accent,
          showSalary: settings.settings.showSalary,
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
    </div>
  );
}
