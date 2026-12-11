import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, PageHeader, Skeleton } from "@/components/dashboard/ui";
import { appOrigin } from "@/lib/auth/create-invites";
import { requireRole } from "@/lib/dashboard/context";
import { getOrgSettings } from "@/lib/dashboard/queries";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Workspace details." />
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const { org } = await requireRole("admin", "/dashboard/settings");
  const settings = await getOrgSettings(org.orgId);
  if (!settings) notFound();
  const careersUrl = `${await appOrigin()}/jobs/${settings.slug}`;

  return (
    <div className="max-w-2xl space-y-6">
      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold text-stone-950">Workspace</h2>
        <SettingsForm name={settings.name} />
      </Card>
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-stone-950">Careers page</h2>
        <p className="mt-1 text-sm text-stone-600">Every open job is listed here automatically.</p>
        <Link href={`/jobs/${settings.slug}`} target="_blank" className="mt-3 inline-block font-mono text-sm break-all text-brand-700 hover:underline">
          {careersUrl} ↗
        </Link>
        <p className="mt-3 text-xs text-stone-500">To change this address, contact support so existing links can be redirected.</p>
      </Card>
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-stone-950">Plan</h2>
        <p className="mt-1 text-sm text-stone-600 capitalize">{settings.plan}</p>
      </Card>
    </div>
  );
}
