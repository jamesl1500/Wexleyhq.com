import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { TypedConfirm } from "@/components/dashboard/typed-confirm";
import { Card, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { getCurrentUser, getMemberships } from "@/lib/auth/session";
import { PORTAL_HOME, PORTAL_SIGN_IN } from "@/lib/portal/paths";
import { switchWorkspace } from "../../dashboard/actions/workspace";
import { deleteAccount } from "../actions";

export const metadata: Metadata = { title: "Delete your account" };

export default function DeleteAccountPage() {
  return (
    <>
      <h1 className="text-[1.75rem] leading-tight font-semibold text-stone-950">Delete your account</h1>
      <Suspense fallback={<Skeleton className="mt-6 h-72 rounded-xl" />}>
        <DeleteAccount />
      </Suspense>
    </>
  );
}

async function DeleteAccount() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Card className="mt-6 p-6 text-sm leading-6 text-stone-700">
        <p>Sign in first, so we know which account to delete.</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/login?next=%2Faccount%2Fdelete" className={buttonClass.secondary}>
            I hire with Wexley
          </Link>
          <Link href={PORTAL_SIGN_IN} className={buttonClass.secondary}>
            I applied for a job
          </Link>
        </div>
        <p className="mt-4 text-stone-500">Candidates: once you&apos;re signed in, the link at the bottom of the page brings you back here.</p>
      </Card>
    );
  }

  const memberships = await getMemberships();
  const owned = memberships.filter((m) => m.role === "owner");
  const one = owned.length === 1;

  return (
    <div className="mt-2 space-y-6 text-sm leading-6 text-stone-700">
      <p>
        You&apos;re signed in as <span className="font-medium break-all text-stone-950">{user.email}</span>.
      </p>

      <Card className="p-6">
        <h2 className="font-semibold text-stone-950">What&apos;s deleted</h2>
        <p className="mt-1">
          Your sign-in and your profile{memberships.length > 0 && ", plus your workspace memberships and saved views"}. This can&apos;t
          be undone.
        </p>
        <h2 className="mt-5 font-semibold text-stone-950">What stays</h2>
        {memberships.length > 0 && (
          <p className="mt-1">
            Notes, scorecards and jobs you wrote belong to the company and stay there, without your name on them.
          </p>
        )}
        <p className="mt-1">
          Any applications you&apos;ve sent belong to the companies you applied to, and you won&apos;t be able to follow them here
          without an account. To have those deleted too, first open each one in{" "}
          <Link href={PORTAL_HOME} className="font-medium text-brand-700 hover:underline">
            your applications
          </Link>{" "}
          and ask that company.
        </p>
      </Card>

      {owned.length > 0 ? (
        <Card className="p-6">
          <h2 className="font-semibold text-stone-950">Delete your {one ? "workspace" : "workspaces"} first</h2>
          <p className="mt-1">
            You own {one ? "this workspace" : "these workspaces"}, so {one ? "it" : "they"} can&apos;t be left without you.
          </p>
          <ul className="mt-4 divide-y divide-stone-100">
            {owned.map((m) => (
              <li key={m.orgId} className="flex items-center justify-between gap-4 py-2.5">
                <span className="min-w-0 truncate font-medium text-stone-900">{m.orgName}</span>
                <form action={switchWorkspace.bind(null, m.orgId, "/dashboard/settings/workspace#delete")}>
                  <button type="submit" className={buttonClass.secondary}>
                    Open settings
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <TypedConfirm
          label="Delete my account"
          pendingLabel="Deleting…"
          title="Delete your account?"
          description="You'll be signed out right away. This can't be undone."
          phrase={user.email}
          action={deleteAccount}
        />
      )}
    </div>
  );
}
