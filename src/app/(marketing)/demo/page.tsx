import Link from "next/link";
import { LeadForm } from "@/components/marketing/lead-form";
import { CheckList, Container, JsonLd } from "@/components/marketing/ui";
import { breadcrumbLd, pageMetadata } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "Book a Demo",
  description:
    "See Wexley in 25 minutes. We'll run one of your real job descriptions through the platform, show resume autofill from the candidate's side, and walk through pipelines, scorecards and permissions.",
  path: "/demo",
});

export default function DemoPage() {
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: "Book a demo", path: "/demo" }])} />
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[36rem] bg-[radial-gradient(55%_60%_at_20%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="grid gap-14 pt-12 pb-24 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:pt-20">
          <div>
            <p className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">Book a demo</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance text-stone-950 sm:text-5xl">
              See your own job, applied for in seconds.
            </h1>
            <p className="mt-6 text-lg leading-8 text-stone-600">
              In 25 minutes we&apos;ll set up one of your real roles, apply to it with a sample resume so you see the
              candidate&apos;s side, and walk through how your team would run the process in Wexley.
            </p>

            <h2 className="mt-12 text-sm font-semibold tracking-wide text-stone-500 uppercase">What you&apos;ll see</h2>
            <CheckList
              className="mt-5"
              items={[
                "Resume autofill from the candidate's side, including your custom questions",
                "Your careers page and job pages, with Google for Jobs markup",
                "Pipelines, scorecards and how interviewer access is scoped",
                "How Wexley uses AI, and the things it never does",
                "Pricing and onboarding for your team size",
              ]}
            />

            <div className="mt-12 rounded-2xl border border-stone-200 bg-white p-6">
              <p className="font-semibold text-stone-950">Prefer to explore on your own?</p>
              <p className="mt-1 text-sm leading-6 text-stone-600">
                Starter is free for your first role. You can{" "}
                <Link href="/signup" className="font-medium text-brand-700 hover:text-brand-800">
                  create a workspace
                </Link>{" "}
                and publish a job in under 30 minutes.
              </p>
            </div>
          </div>

          <div className="relative rounded-3xl bg-white p-6 shadow-xl ring-1 shadow-stone-900/5 ring-stone-200 sm:p-10">
            <h2 className="text-xl font-semibold text-stone-950">Tell us a little about your hiring</h2>
            <p className="mt-1 mb-8 text-sm text-stone-500">We&apos;ll tailor the demo to what you need.</p>
            <LeadForm kind="demo" />
          </div>
        </Container>
      </section>
    </>
  );
}
