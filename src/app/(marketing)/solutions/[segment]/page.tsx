import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Mockup, Stage } from "@/components/marketing/mockup";
import {
  Arrow,
  Breadcrumbs,
  ButtonLink,
  CheckList,
  Container,
  DetailSkeleton,
  CtaBand,
  FaqList,
  JsonLd,
  SectionHeading,
} from "@/components/marketing/ui";
import { plans } from "@/lib/marketing/content/pricing";
import { getSolution, solutions } from "@/lib/marketing/content/solutions";
import { breadcrumbLd, faqLd, pageMetadata } from "@/lib/marketing/seo";

export function generateStaticParams() {
  return solutions.map((s) => ({ segment: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/solutions/[segment]">) {
  const { segment } = await params;
  const solution = getSolution(segment);
  if (!solution) return {};
  return pageMetadata({
    title: solution.seoTitle,
    description: solution.seoDescription,
    path: `/solutions/${solution.slug}`,
  });
}

// The whole page depends on the URL, so it streams behind a hero-shaped
// fallback; that keeps the route's App Shell shared across links.
export default function SolutionPage({ params }: PageProps<"/solutions/[segment]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Solution params={params} />
    </Suspense>
  );
}

async function Solution({ params }: Pick<PageProps<"/solutions/[segment]">, "params">) {
  const { segment } = await params;
  const solution = getSolution(segment);
  if (!solution) notFound();

  const trail = [{ name: solution.name, path: `/solutions/${solution.slug}` }];
  const plan = plans.find((p) => p.id === solution.recommendedPlan)!;
  const others = solutions.filter((s) => s.slug !== solution.slug);

  return (
    <>
      <JsonLd data={[breadcrumbLd(trail), faqLd(solution.faqs)]} />

      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[32rem] bg-[radial-gradient(55%_60%_at_30%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="grid items-center gap-14 pt-10 pb-20 lg:grid-cols-2 lg:pb-28">
          <div>
            <Breadcrumbs trail={trail} />
            <SectionHeading as="h1" eyebrow={solution.eyebrow} title={solution.headline} lead={solution.lead} className="mt-8" />
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href={`/demo?segment=${solution.slug}`} size="lg">
                Book a demo
                <Arrow />
              </ButtonLink>
              <ButtonLink href={plan.cta.href} variant="secondary" size="lg">
                {plan.cta.label}
              </ButtonLink>
            </div>
          </div>
          <Stage>
            <Mockup kind={solution.hero} />
          </Stage>
        </Container>
      </section>

      {/* Pains */}
      <section className="border-y border-stone-200 bg-white py-24">
        <Container>
          <SectionHeading eyebrow="Sound familiar?" title="What gets in the way" />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {solution.pains.map((p) => (
              <div key={p.title} className="rounded-2xl bg-stone-50 p-7 ring-1 ring-stone-200">
                <h3 className="font-semibold text-stone-950">{p.title}</h3>
                <p className="mt-2 leading-7 text-stone-600">{p.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Outcomes */}
      <section className="py-24 sm:py-32">
        <Container>
          <SectionHeading eyebrow="How Wexley helps" title="What changes with Wexley" />
          <div className="mt-20 space-y-28">
            {solution.outcomes.map((o, i) => (
              <div key={o.title} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
                <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
                  <h3 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-balance text-stone-950 sm:text-3xl">{o.title}</h3>
                  <p className="mt-4 text-lg leading-8 text-stone-600">{o.body}</p>
                  <CheckList items={o.points} className="mt-6" />
                </div>
                <Stage className={i % 2 === 1 ? "lg:order-1" : undefined}>
                  <Mockup kind={o.mockup} />
                </Stage>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Recommended plan */}
      <section className="pb-24">
        <Container>
          <div className="grid items-center gap-8 rounded-3xl bg-brand-50 p-8 ring-1 ring-brand-200 sm:p-12 lg:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="text-sm font-semibold text-brand-700">Recommended for {solution.name.toLowerCase()}</p>
              <h2 className="font-heading mt-2 text-3xl font-semibold tracking-[-0.02em] text-stone-950">
                {plan.name}: {plan.price}
                {plan.price.startsWith("$") && <span className="text-lg font-normal text-stone-500"> {plan.priceNote}</span>}
              </h2>
              <p className="mt-3 text-stone-700">{plan.blurb}</p>
              <CheckList items={plan.features.slice(0, 4)} className="mt-6" />
            </div>
            <div className="flex flex-col gap-3 lg:items-end">
              <ButtonLink href={plan.cta.href} size="lg" className="w-full lg:w-auto">
                {plan.cta.label}
                <Arrow />
              </ButtonLink>
              <Link href="/pricing" className="text-center text-sm font-medium text-brand-700 hover:text-brand-800">
                Compare all plans
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <section className="pb-24 sm:pb-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <SectionHeading eyebrow="FAQ" title="Common questions" />
          <FaqList faqs={solution.faqs} />
        </Container>
      </section>

      <section className="pb-24">
        <Container>
          <h2 className="text-xl font-semibold text-stone-950">Other ways teams use Wexley</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {others.map((s) => (
              <Link
                key={s.slug}
                href={`/solutions/${s.slug}`}
                className="group rounded-xl border border-stone-200 bg-white p-5 transition hover:border-brand-300"
              >
                <p className="font-medium text-stone-950 group-hover:text-brand-700">{s.name}</p>
                <p className="mt-1 text-sm leading-6 text-stone-600">{s.headline}</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
