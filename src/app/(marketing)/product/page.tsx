import Link from "next/link";
import { Mockup, Stage } from "@/components/marketing/mockup";
import { PipelineMock } from "@/components/marketing/mockups";
import {
  Arrow,
  Breadcrumbs,
  ButtonLink,
  CheckList,
  Container,
  CtaBand,
  JsonLd,
  SectionHeading,
} from "@/components/marketing/ui";
import { features } from "@/lib/marketing/content/features";
import { breadcrumbLd, pageMetadata, softwareLd } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "The Wexley Platform: Applicant Tracking, Careers Pages & Resume Autofill",
  description:
    "One hiring platform from job post to offer: Claude-powered resume autofill, hosted careers pages with Google for Jobs markup, per-job pipelines, structured scorecards and role-based access.",
  path: "/product",
});

const trail = [{ name: "Product", path: "/product" }];

const capabilities = [
  {
    group: "Attract",
    items: ["Hosted careers page", "SEO-ready job pages", "JobPosting structured data", "Salary ranges in any currency"],
  },
  {
    group: "Apply",
    items: ["Resume autofill with Claude", "PDF and Word resumes", "Custom questions per job", "No candidate login"],
  },
  {
    group: "Evaluate",
    items: ["Pipeline per job", "Structured scorecards", "Team notes", "Application event history"],
  },
  {
    group: "Govern",
    items: ["Five team roles", "Row-level security", "Private resume storage", "Never AI scoring or ranking"],
  },
];

export default function ProductPage() {
  return (
    <>
      <JsonLd data={[breadcrumbLd(trail), softwareLd()]} />

      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[34rem] bg-[radial-gradient(55%_60%_at_50%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="pt-10 pb-16 text-center">
          <div className="flex justify-center">
            <Breadcrumbs trail={trail} />
          </div>
          <SectionHeading
            as="h1"
            align="center"
            eyebrow="The platform"
            title="One place to attract, evaluate and hire."
            lead="Wexley brings your careers page, applications, pipeline and interview feedback together, with an application experience candidates actually finish."
            className="mt-8"
          />
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href="/demo" size="lg">
              Book a demo
              <Arrow />
            </ButtonLink>
            <ButtonLink href="/pricing" variant="secondary" size="lg">
              See pricing
            </ButtonLink>
          </div>
        </Container>
        <Container className="pb-24">
          <Stage className="mx-auto max-w-4xl">
            <PipelineMock />
          </Stage>
        </Container>
      </section>

      {/* Capability map */}
      <section className="border-y border-stone-200 bg-white py-24">
        <Container>
          <SectionHeading eyebrow="Capabilities" title="Everything an in-house recruiting team needs" />
          <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {capabilities.map((c) => (
              <div key={c.group}>
                <h3 className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">{c.group}</h3>
                <CheckList items={c.items} className="mt-5" />
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Feature tour */}
      <section className="py-24 sm:py-32">
        <Container className="space-y-28">
          {features.map((f, i) => (
            <div key={f.slug} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
              <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
                <p className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">{f.eyebrow}</p>
                <h2 className="font-heading mt-3 text-3xl font-semibold tracking-[-0.02em] text-balance text-stone-950">{f.headline}</h2>
                <p className="mt-4 text-lg leading-8 text-stone-600">{f.lead}</p>
                <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                  {f.benefits.slice(0, 4).map((b) => (
                    <li key={b.title} className="rounded-lg bg-white p-3.5 text-sm ring-1 ring-stone-200">
                      <span className="font-medium text-stone-900">{b.title}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/product/${f.slug}`}
                  className="mt-8 inline-flex items-center gap-1.5 font-medium text-brand-700 hover:text-brand-800"
                >
                  Explore {f.name.toLowerCase()} <Arrow />
                </Link>
              </div>
              <Stage className={i % 2 === 1 ? "lg:order-1" : undefined}>
                <Mockup kind={f.hero} />
              </Stage>
            </div>
          ))}
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
