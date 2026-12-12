import Link from "next/link";
import { Suspense } from "react";
import { Card, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { HIRING_ROLES } from "@/lib/auth/onboarding";
import { getDashboardContext } from "@/lib/dashboard/context";
import { ROLE_LABELS } from "@/lib/dashboard/permissions";
import { LeaveWorkspace, ProfileForm } from "./profile-form";

export const metadata = { title: "Settings" };

export default function ProfileSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 max-w-2xl rounded-xl" />}>
      <Profile />
    </Suspense>
  );
}

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["⌘", "K"], label: "Search candidates and jobs, run commands" },
  { keys: ["/"], label: "Open search" },
  { keys: ["g", "o"], label: "Go to Overview" },
  { keys: ["g", "j"], label: "Go to Jobs" },
  { keys: ["g", "c"], label: "Go to Candidates" },
  { keys: ["g", "i"], label: "Go to Interviews" },
  { keys: ["j", "k"], label: "Next / previous candidate (on a candidate)" },
  { keys: ["Ctrl", "Enter"], label: "Save a note" },
];

async function Profile() {
  const { user, org } = await getDashboardContext("/dashboard/settings");
  const hiringRole = HIRING_ROLES.some((r) => r.value === user.hiringRole) ? user.hiringRole! : "";

  return (
    <div className="max-w-2xl space-y-6">
      <Card className="animate-fade-up p-6">
        <h2 className="text-sm font-semibold text-stone-950">Your profile</h2>
        <p className="mt-1 text-sm text-stone-600">How you appear to teammates on notes, scorecards and the activity feed.</p>
        <div className="mt-5">
          <ProfileForm fullName={user.fullName ?? ""} hiringRole={hiringRole} email={user.email} />
        </div>
      </Card>

      <Card className="animate-fade-up p-6 [animation-delay:60ms]">
        <h2 className="text-sm font-semibold text-stone-950">Keyboard shortcuts</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
          {SHORTCUTS.map((s) => (
            <div key={s.label} className="flex items-center justify-between gap-3 sm:justify-start">
              <dt className="flex shrink-0 gap-1">
                {s.keys.map((k) => (
                  <kbd key={k} className="min-w-6 rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-center text-xs font-medium text-stone-700 shadow-[0_1px_0_var(--color-stone-200)]">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="text-stone-600">{s.label}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card className="animate-fade-up p-6 [animation-delay:120ms]">
        <h2 className="text-sm font-semibold text-stone-950">Workspace membership</h2>
        <p className="mt-1 text-sm text-stone-600">
          Your role at <span className="font-medium text-stone-900">{org.orgName}</span>:{" "}
          <span className="font-medium text-stone-900">{ROLE_LABELS[org.role]}</span>
        </p>
        {org.role === "owner" ? (
          <p className="mt-3 text-sm text-stone-500">
            Owners can&apos;t leave their workspace, but you can{" "}
            <Link href="/dashboard/settings/workspace#delete" className="font-medium text-brand-700 hover:underline">
              delete it
            </Link>
            .
          </p>
        ) : (
          <LeaveWorkspace orgName={org.orgName} />
        )}
      </Card>

      <Card className="animate-fade-up p-6 [animation-delay:180ms]">
        <h2 className="text-sm font-semibold text-stone-950">Delete your account</h2>
        <p className="mt-1 text-sm text-stone-600">
          Removes your sign-in and profile from Wexley. Your notes and scorecards stay with the company, without your name.
        </p>
        <Link href="/account/delete" className={cx(buttonClass.danger, "mt-4")}>
          Delete my account
        </Link>
      </Card>
    </div>
  );
}
