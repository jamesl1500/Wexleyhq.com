import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  Arrow,
  Breadcrumbs,
  ButtonLink,
  Check,
  CheckList,
  Container,
  CtaBand,
  DetailSkeleton,
  JsonLd,
  SectionHeading,
} from "@/components/marketing/ui";
import { TRIAL_DAYS, isPaidPlanId } from "@/lib/billing/plans";
import { comparison, plans, type Plan } from "@/lib/marketing/content/pricing";
import { breadcrumbLd, pageMetadata, productLd } from "@/lib/marketing/seo";

export function generateStaticParams() {
  return plans.map((p) => ({ plan: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/pricing/[plan]">) {
  const { plan: id } = await params;
  const plan = plans.find((p) => p.id === id);
  if (!plan) return {};
  return pageMetadata({ title: plan.seoTitle, description: plan.seoDescription, path: `/pricing/${plan.id}` });
}

export default function PlanPage({ params }: PageProps<"/pricing/[plan]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <PlanDetail params={params} />
    </Suspense>
  );
}

const usd = (amount: number) => `$${amount.toLocaleString("en-US")}`;

/** Every way of paying for the plan, so the page shows each price the structured data lists. */
function billingOptions(plan: Plan): { label: string; price: string; note: string }[] {
  if (!plan.amounts) return [{ label: "Annual agreement", price: plan.price, note: "Priced by volume. Talk to us." }];
  const { month, year } = plan.amounts;
  if (year === undefined) return [{ label: "Free plan", price: usd(month), note: "No credit card required." }];
  return [
    { label: "Billed annually", price: usd(year), note: `per year, which works out to ${usd(year / 12)} a month` },
    { label: "Billed monthly", price: usd(month), note: "per month" },
  ];
}

async function PlanDetail({ params }: Pick<PageProps<"/pricing/[plan]">, "params">) {
  const { plan: id } = await params;
  const index = plans.findIndex((p) => p.id === id);
  if (index < 0) notFound();
  const plan = plans[index];

  const trail = [
    { name: "Pricing", path: "/pricing" },
    { name: plan.name, path: `/pricing/${plan.id}` },
  ];
  const product = productLd(plan);

  return (
    <>
      <JsonLd data={product ? [breadcrumbLd(trail), product] : breadcrumbLd(trail)} />

      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[32rem] bg-[radial-gradient(55%_60%_at_30%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="grid gap-12 pt-10 pb-20 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <Breadcrumbs trail={trail} />
            <SectionHeading as="h1" eyebrow="Pricing" title={`Wexley ${plan.name}`} lead={plan.blurb} className="mt-8" />
            <CheckList items={plan.features} className="mt-8" />
          </div>

          <div className="self-start rounded-3xl bg-white p-8 ring-1 ring-stone-200">
            <dl className="divide-y divide-stone-200">
              {billingOptions(plan).map((option) => (
                <div key={option.label} className="py-5 first:pt-0">
                  <dt className="text-sm font-medium text-stone-600">{option.label}</dt>
                  <dd className="mt-1">
                    <span className="font-heading text-4xl font-semibold tracking-[-0.02em] text-stone-950">
                      {option.price}
                    </span>
                    <span className="block text-sm text-stone-500">{option.note}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <ButtonLink href={plan.cta.href} size="lg" className="mt-4 w-full">
              {plan.cta.label}
              <Arrow />
            </ButtonLink>
            {isPaidPlanId(plan.id) && (
              <p className="mt-4 text-sm leading-6 text-stone-600">
                Your first paid subscription starts with a {TRIAL_DAYS}-day free trial. You add a card at the start and
                aren&apos;t charged until it ends. Prices are in US dollars, before any tax.
              </p>
            )}
          </div>
        </Container>
      </section>

      <section className="border-y border-stone-200 bg-white py-20" aria-labelledby="included-heading">
        <Container>
          <h2 id="included-heading" className="font-heading text-3xl font-semibold tracking-[-0.02em] text-stone-950">
            What {plan.name} includes
          </h2>
          <div className="mt-10 grid gap-10 md:grid-cols-2">
            {comparison.map((section) => (
              <div key={section.group}>
                <h3 className="text-sm font-semibold text-brand-700">{section.group}</h3>
                <dl className="mt-3 divide-y divide-stone-100 border-y border-stone-100 text-sm">
                  {section.rows.map((row) => {
                    const value = row.values[index];
                    return (
                      <div key={row.label} className="flex items-center justify-between gap-4 py-3">
                        <dt className="text-stone-700">{row.label}</dt>
                        <dd className="shrink-0 text-stone-700">
                          {value === true ? (
                            <>
                              <Check className="size-5 text-brand-600" />
                              <span className="sr-only">Included</span>
                            </>
                          ) : value === false ? (
                            <span className="text-stone-400">Not included</span>
                          ) : (
                            value
                          )}
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-20">
        <Container>
          <h2 className="text-xl font-semibold text-stone-950">Other plans</h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {plans
              .filter((p) => p.id !== plan.id)
              .map((p) => (
                <Link
                  key={p.id}
                  href={`/pricing/${p.id}`}
                  className="group rounded-xl border border-stone-200 bg-white p-5 transition hover:border-brand-300"
                >
                  <p className="font-medium text-stone-950 group-hover:text-brand-700">
                    {p.name}: {p.price}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-stone-600">{p.blurb}</p>
                </Link>
              ))}
          </div>
          <Link href="/pricing" className="mt-6 inline-block text-sm font-medium text-brand-700 hover:text-brand-800">
            Compare all plans
          </Link>
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
