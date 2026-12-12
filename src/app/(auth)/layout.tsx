import Link from "next/link";
import { Logo } from "@/components/marketing/logo";
import { AiBadge, ApplicationMock } from "@/components/marketing/mockups";
import { legal } from "@/lib/marketing/legal";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh flex-1 lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-10">
        <Link href="/" aria-label="Wexley home" className="self-start">
          <Logo />
        </Link>
        <main className="mx-auto flex w-full max-w-[25rem] flex-1 flex-col justify-center py-12">{children}</main>
        <p className="text-center text-xs text-stone-500">
          {legal.published && (
            <>
              By continuing you agree to Wexley&apos;s{" "}
              <Link href="/terms" className="underline underline-offset-2 hover:text-stone-950">
                terms
              </Link>
              . Our{" "}
              <Link href="/privacy" className="underline underline-offset-2 hover:text-stone-950">
                privacy policy
              </Link>{" "}
              explains how we use your data.{" "}
            </>
          )}
          Need help?{" "}
          <a href="mailto:hello@wexleyhq.com" className="font-medium text-stone-700 hover:text-stone-950">
            hello@wexleyhq.com
          </a>
        </p>
      </div>

      <aside
        aria-hidden="true"
        className="relative isolate hidden overflow-hidden bg-stone-950 lg:flex lg:flex-col lg:justify-center lg:px-16 xl:px-24"
      >
        <div className="absolute -top-32 -right-32 -z-10 size-[34rem] rounded-full bg-brand-600/40 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 -z-10 size-[28rem] rounded-full bg-brand-800/40 blur-3xl" />
        <div className="max-w-lg">
          <AiBadge>Resume autofill, powered by Claude</AiBadge>
          <p className="mt-6 font-heading text-4xl leading-tight font-semibold tracking-[-0.02em] text-balance text-white">
            Complete applications from the people you actually want to hire.
          </p>
          <p className="mt-4 leading-7 text-stone-400">
            Candidates upload a resume and review a finished application. You get structured, accurate data, and
            every hiring decision stays with your team.
          </p>
        </div>
        <div className="mt-12 max-w-md">
          <ApplicationMock />
        </div>
      </aside>
    </div>
  );
}
