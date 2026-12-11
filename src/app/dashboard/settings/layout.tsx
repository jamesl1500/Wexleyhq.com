import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/dashboard/ui";
import { getDashboardContext } from "@/lib/dashboard/context";
import { isAdmin } from "@/lib/dashboard/permissions";
import { SettingsTabs } from "./tabs";

export default function SettingsLayout({ children }: LayoutProps<"/dashboard/settings">) {
  return (
    <>
      <PageHeader title="Settings" description="Your profile, your workspace and your plan." />
      <Suspense fallback={<Skeleton className="mb-8 h-10 w-80" />}>
        <Tabs />
      </Suspense>
      {children}
    </>
  );
}

async function Tabs() {
  const { org } = await getDashboardContext();
  const tabs = [
    { href: "/dashboard/settings", label: "Profile" },
    ...(isAdmin(org.role)
      ? [
          { href: "/dashboard/settings/workspace", label: "Workspace" },
          { href: "/dashboard/settings/billing", label: "Plan & billing" },
        ]
      : []),
  ];
  return <SettingsTabs tabs={tabs} />;
}
