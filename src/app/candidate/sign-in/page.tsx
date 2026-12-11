import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/marketing/logo";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Track your applications",
  description: "Sign in with the email you applied with to see where your applications stand.",
  robots: { index: false },
};

export default function CandidateSignIn({ searchParams }: PageProps<"/candidate/sign-in">) {
  return (
    <div className="flex min-h-dvh flex-col bg-stone-50 px-6 py-8">
      <Link href="/" aria-label="Wexley home" className="self-start">
        <Logo />
      </Link>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-stone-200">
          <Suspense fallback={<div className="h-64" />}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
        <p className="mt-6 text-center text-xs leading-5 text-stone-500">
          Hiring on Wexley?{" "}
          <Link href="/login" className="font-medium text-stone-700 hover:text-stone-950">
            Sign in to your workspace
          </Link>
        </p>
      </main>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/candidate/sign-in">["searchParams"] }) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : null;
  const linkInvalid = params.error === "link_invalid";
  return <SignInForm next={next} linkInvalid={linkInvalid} />;
}
