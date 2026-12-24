import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/marketing/logo";
import { getCurrentUser } from "@/lib/auth/session";
import { legal } from "@/lib/marketing/legal";
import { signOutCandidate } from "../actions";

export const metadata: Metadata = {
  title: { default: "Your applications", template: "%s · Wexley" },
  robots: { index: false, follow: false },
};

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-4 px-6">
          <Link href="/candidate" aria-label="Your applications" className="flex items-center gap-3">
            <Logo />
            <span className="hidden border-l border-stone-200 pl-3 text-sm font-medium text-stone-600 sm:block">
              Your applications
            </span>
          </Link>
          <Suspense fallback={<span className="h-4 w-40 animate-pulse rounded bg-stone-100" />}>
            <Account />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">{children}</main>
      <footer className="mx-auto w-full max-w-3xl px-6 pb-10 text-xs leading-5 text-stone-500">
        Wexley hosts applications for the companies you apply to. Each company sees only the applications you sent
        them. Questions about a role? Reply to any email from that company.{" "}
        <Link href="/account/delete" className="underline underline-offset-2 hover:text-stone-900">
          Delete your account
        </Link>
        {" · "}
        <Link href="/onboarding" className="underline underline-offset-2 hover:text-stone-900">
          Hiring? Create a workspace
        </Link>
        {legal.published && (
          <>
            {" · "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-stone-900">
              Privacy
            </Link>
          </>
        )}
      </footer>
    </div>
  );
}

async function Account() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <div className="flex min-w-0 items-center gap-4 text-sm">
      <span className="hidden truncate text-stone-500 sm:block" title={user.email}>
        {user.email}
      </span>
      <form action={signOutCandidate}>
        <button type="submit" className="font-medium text-stone-600 hover:text-stone-950">
          Sign out
        </button>
      </form>
    </div>
  );
}
