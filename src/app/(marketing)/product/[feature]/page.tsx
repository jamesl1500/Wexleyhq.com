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
  Eyebrow,
  FaqList,
  JsonLd,
  SectionHeading,
} from "@/components/marketing/ui";
import { features, getFeature } from "@/lib/marketing/content/features";
import { breadcrumbLd, faqLd, pageMetadata } from "@/lib/marketing/seo";

export function generateStaticParams() {
  return features.map((f) => ({ feature: f.slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[feature]">) {
  const { feature: slug } = await params;
  const feature = getFeature(slug);
  if (!feature) return {};
  return pageMetadata({ title: feature.seoTitle, description: feature.seoDescription, path: `/product/${feature.slug}` });
}

// The whole page depends on the URL, so it streams behind a hero-shaped
// fallback; that keeps the route's App Shell shared across links.
export default function FeaturePage({ params }: PageProps<"/product/[feature]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Feature params={params} />
    </Suspense>
  );
}

async function Feature({ params }: Pick<PageProps<"/product/[feature]">, "params">) {
  const { feature: slug } = await params;
  const feature = getFeature(slug);
  if (!feature) notFound();

  const path = `/product/${feature.slug}`;
  const trail = [
    { name: "Product", path: "/product" },
    { name: feature.name, path },
  ];
  const related = features.filter((f) => f.slug !== feature.slug);

  return (
    <>
      <JsonLd data={[breadcrumbLd(trail), faqLd(feature.faqs)]} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[32rem] bg-[radial-gradient(55%_60%_at_30%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="grid items-center gap-14 pt-10 pb-20 lg:grid-cols-2 lg:pb-28">
          <div>
            <Breadcrumbs trail={trail} />
            <SectionHeading as="h1" eyebrow={feature.eyebrow} title={feature.headline} lead={feature.lead} className="mt-8" />
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/demo" size="lg">
                Book a demo
                <Arrow />
              </ButtonLink>
              <ButtonLink href="/signup" variant="secondary" size="lg">
                Start free
              </ButtonLink>
            </div>
          </div>
          <Stage>
            <Mockup kind={feature.hero} />
          </Stage>
        </Container>
      </section>

      {/* Steps */}
      <section className="border-y border-stone-200 bg-white py-20">
        <Container>
          <h2 className="text-sm font-semibold tracking-wide text-stone-500 uppercase">How it works</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
            {feature.steps.map((s, i) => (
              <li key={s.title} className="border-l-2 border-brand-200 pl-5">
                <span className="font-mono text-xs text-brand-600">Step {i + 1}</span>
                <h3 className="mt-1 font-semibold text-stone-950">{s.title}</h3>
                <p className="mt-2 text-sm leading-6 text-stone-600">{s.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Deep dives */}
      <section className="py-24 sm:py-32">
        <Container className="space-y-28">
          {feature.sections.map((s, i) => (
            <div key={s.title} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
              <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
                <Eyebrow>{s.eyebrow}</Eyebrow>
                <h2 className="font-heading mt-3 text-3xl font-semibold tracking-[-0.02em] text-balance text-stone-950">{s.title}</h2>
                <p className="mt-4 text-lg leading-8 text-stone-600">{s.body}</p>
                <CheckList items={s.points} className="mt-6" />
              </div>
              <Stage className={i % 2 === 1 ? "lg:order-1" : undefined}>
                <Mockup kind={s.mockup} />
              </Stage>
            </div>
          ))}
        </Container>
      </section>

      {/* Benefits */}
      <section className="bg-white py-24 sm:py-32">
        <Container>
          <SectionHeading eyebrow="Why teams choose it" title={`What ${feature.name.toLowerCase()} does for you`} />
          <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {feature.benefits.map((b) => (
              <div key={b.title}>
                <div className="h-0.5 w-8 bg-brand-500" />
                <h3 className="mt-5 font-semibold text-stone-950">{b.title}</h3>
                <p className="mt-2 leading-7 text-stone-600">{b.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* FAQ */}
      <section className="py-24 sm:py-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <SectionHeading eyebrow="FAQ" title={`${feature.name}: common questions`} />
          <FaqList faqs={feature.faqs} />
        </Container>
      </section>

      {/* Related */}
      <section className="pb-24">
        <Container>
          <h2 className="text-xl font-semibold text-stone-950">More of the platform</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {related.map((r) => (
              <Link
                key={r.slug}
                href={`/product/${r.slug}`}
                className="group rounded-xl border border-stone-200 bg-white p-5 transition hover:border-brand-300"
              >
                <p className="font-medium text-stone-950 group-hover:text-brand-700">{r.name}</p>
                <p className="mt-1 text-sm leading-6 text-stone-600">{r.headline}</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
