import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/marketing/ui";
import { getInvitation } from "@/lib/auth/invitations";
import { INVITE_ROLES } from "@/lib/auth/onboarding";
import { getCurrentUser } from "@/lib/auth/session";
import { signOutAndSwitch } from "./actions";
import { AcceptInviteForm } from "./accept-form";

export const metadata: Metadata = {
  title: "Join your team",
  robots: { index: false, follow: false },
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<InviteSkeleton />}>
      <Invite params={params} />
    </Suspense>
  );
}

async function Invite({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  const [invite, user] = await Promise.all([getInvitation(token), getCurrentUser()]);

  if (!invite || invite.status !== "open") {
    return (
      <Message
        title={invite?.status === "accepted" ? "This invitation has been used" : "This invitation isn't valid"}
        body={
          invite?.status === "expired"
            ? "Invitations expire after 14 days. Ask the person who invited you to send a new one."
            : invite?.status === "accepted"
              ? "If it was yours, sign in to reach your workspace."
              : "The link may be incomplete or the invitation may have been revoked. Ask your teammate for a new link."
        }
        action={{ href: user ? "/dashboard" : "/login", label: user ? "Go to dashboard" : "Sign in" }}
      />
    );
  }

  const roleLabel = INVITE_ROLES.find((r) => r.value === invite.role)?.label ?? invite.role;
  const next = `/invite/${token}`;
  const heading = (
    <>
      <p className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">You&apos;re invited</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance text-stone-950">
        Join {invite.orgName} on Wexley
      </h1>
      <p className="mt-3 leading-7 text-stone-600">
        {invite.inviterName ? `${invite.inviterName} invited you` : "You've been invited"} to join as{" "}
        <span className="font-medium text-stone-900">{roleLabel}</span>. This invitation is for{" "}
        <span className="font-medium text-stone-900">{invite.email}</span>.
      </p>
    </>
  );

  if (!user) {
    return (
      <div>
        {heading}
        <div className="mt-8 space-y-3">
          <ButtonLink
            href={`/signup?next=${encodeURIComponent(next)}&email=${encodeURIComponent(invite.email)}`}
            className="w-full"
          >
            Create your account
          </ButtonLink>
          <ButtonLink href={`/login?next=${encodeURIComponent(next)}`} variant="secondary" className="w-full">
            I already have an account
          </ButtonLink>
        </div>
      </div>
    );
  }

  if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    return (
      <div>
        {heading}
        <div className="mt-6 rounded-lg bg-amber-50 p-4 text-sm leading-6 text-amber-900 ring-1 ring-amber-200">
          You&apos;re signed in as <strong>{user.email}</strong>. Sign in with {invite.email} to accept this
          invitation.
        </div>
        <form action={signOutAndSwitch.bind(null, token)} className="mt-6">
          <button
            type="submit"
            className="h-11 w-full rounded-lg bg-brand-600 font-medium text-white shadow-sm hover:bg-brand-700"
          >
            Sign out and switch account
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      {heading}
      <AcceptInviteForm token={token} orgName={invite.orgName} />
    </div>
  );
}

function Message({ title, body, action }: { title: string; body: string; action: { href: string; label: string } }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">{title}</h1>
      <p className="mt-3 leading-7 text-stone-600">{body}</p>
      <ButtonLink href={action.href} className="mt-8 w-full">
        {action.label}
      </ButtonLink>
    </div>
  );
}

function InviteSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading invitation" className="animate-pulse">
      <div className="h-4 w-24 rounded bg-stone-200" />
      <div className="mt-3 h-8 w-3/4 rounded bg-stone-200" />
      <div className="mt-4 h-16 rounded bg-stone-100" />
      <div className="mt-8 h-11 rounded-lg bg-stone-200" />
    </div>
  );
}
