import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/marketing/logo";
import { signOut } from "../(auth)/actions";
import { OnboardingSteps } from "./steps";

export const metadata: Metadata = {
  title: "Set up your workspace",
  robots: { index: false, follow: false },
};

export default function OnboardingLayout({ children }: LayoutProps<"/onboarding">) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-[radial-gradient(60%_40%_at_50%_0%,var(--color-brand-50),transparent)]">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-5">
        <Logo />
        <OnboardingSteps />
        <form action={signOut}>
          <button type="submit" className="text-sm text-stone-500 hover:text-stone-900">
            Sign out
          </button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-6 pt-8 pb-20 sm:pt-14">{children}</main>
      <footer className="pb-8 text-center text-xs text-stone-500">
        Not for you?{" "}
        <Link href="/account/delete" className="underline underline-offset-2 hover:text-stone-900">
          Delete your account
        </Link>
      </footer>
    </div>
  );
}
