import Link from "next/link";
import {
  Arrow,
  Breadcrumbs,
  ButtonLink,
  Check,
  Container,
  CtaBand,
  FaqList,
  JsonLd,
  SectionHeading,
  cx,
} from "@/components/marketing/ui";
import { comparison, plans } from "@/lib/marketing/content/pricing";
import { breadcrumbLd, faqLd, pageMetadata, planOffers, softwareLd, type Faq } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "Pricing: Free ATS for Your First Role, Simple Plans to Scale",
  description:
    "Wexley pricing: Starter is free for one open role with resume autofill and a careers page. Essentials covers small teams with 5 open jobs, team roles and scorecards. Growth makes jobs and seats unlimited. Enterprise adds a custom domain, a security review and volume pricing.",
  path: "/pricing",
});

const trail = [{ name: "Pricing", path: "/pricing" }];

const faqs: Faq[] = [
  {
    q: "Is the Starter plan really free?",
    a: "Yes. Starter is free for one open job at a time, with your careers page, resume autofill and the default pipeline included. No credit card is required.",
  },
  {
    q: "How does the free trial work?",
    a: "Essentials and Growth both start with a 14-day free trial. You add a card at the start and aren't charged until the trial ends; cancel before then and your workspace moves to Starter with nothing deleted.",
  },
  {
    q: "Do you charge per application or per resume parsed?",
    a: "No. Plans aren't metered by applications or autofills, so a popular role never costs you more.",
  },
  {
    q: "Can I change plans later?",
    a: "Anytime. Upgrades take effect immediately. Downgrades apply at the end of your billing period.",
  },
  {
    q: "Do you offer discounts for nonprofits or early-stage startups?",
    a: "Yes. Book a demo or email us and tell us about your organization.",
  },
  {
    q: "What does Enterprise include beyond Growth?",
    a: "A custom careers domain, a security review with a data processing agreement, volume-based pricing, a dedicated success manager and early access to SSO.",
  },
];

function Cell({ value }: { value: string | boolean }) {
  if (value === true) return <Check className="mx-auto size-5 text-brand-600" />;
  if (value === false) return <span className="text-stone-300">—</span>;
  return <span className="text-sm text-stone-700">{value}</span>;
}

export default function PricingPage() {
  return (
    <>
      <JsonLd
        data={[
          breadcrumbLd(trail),
          faqLd(faqs),
          softwareLd(plans.flatMap(planOffers)),
        ]}
      />

      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[32rem] bg-[radial-gradient(55%_60%_at_50%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="pt-10 pb-16 text-center">
          <div className="flex justify-center">
            <Breadcrumbs trail={trail} />
          </div>
          <SectionHeading
            as="h1"
            align="center"
            eyebrow="Pricing"
            title="Start free. Upgrade when you're hiring at scale."
            lead="Every plan includes resume autofill and a careers page. No per-application fees, ever."
            className="mt-8"
          />
        </Container>

        <Container className="pb-24">
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {plans.map((plan) => (
              <div
                key={plan.id}
                className={cx(
                  "relative flex flex-col rounded-3xl bg-white p-7",
                  plan.highlighted ? "shadow-xl shadow-brand-900/10 ring-2 ring-brand-600" : "ring-1 ring-stone-200",
                )}
              >
                {plan.highlighted && (
                  <span className="absolute -top-3 left-8 rounded-full bg-brand-600 px-3 py-1 text-xs font-medium text-white">
                    Most popular
                  </span>
                )}
                <h2 className="text-lg font-semibold text-stone-950">{plan.name}</h2>
                <p className="mt-1 text-sm text-stone-600">{plan.blurb}</p>
                <p className="mt-6 flex items-baseline gap-2">
                  <span className="font-heading text-5xl font-semibold tracking-[-0.02em] text-stone-950">{plan.price}</span>
                  <span className="text-sm text-stone-500">{plan.priceNote}</span>
                </p>
                {plan.monthly && <p className="mt-1 text-sm text-stone-500">{plan.monthly}</p>}
                <ButtonLink
                  href={plan.cta.href}
                  variant={plan.highlighted ? "primary" : "secondary"}
                  className="mt-8"
                >
                  {plan.cta.label}
                </ButtonLink>
                <Link
                  href={`/pricing/${plan.id}`}
                  className="mt-3 text-center text-sm font-medium text-brand-700 hover:text-brand-800"
                >
                  {plan.name} plan details
                </Link>
                <ul className="mt-8 space-y-3 text-sm">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-3 text-stone-700">
                      <Check className="mt-0.5 text-brand-600" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-8 text-center text-sm text-stone-500">
            Not sure which plan fits?{" "}
            <Link href="/demo" className="font-medium text-brand-700 hover:text-brand-800">
              Talk to us
            </Link>{" "}
            and we&apos;ll help you choose.
          </p>
        </Container>
      </section>

      {/* Comparison */}
      <section className="border-y border-stone-200 bg-white py-24" aria-labelledby="compare-heading">
        <Container>
          <h2 id="compare-heading" className="font-heading text-3xl font-semibold tracking-[-0.02em] text-stone-950">
            Compare plans
          </h2>
          <div className="mt-10 overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left">
              <thead className="sticky top-16 bg-white">
                <tr className="border-b border-stone-200">
                  <th scope="col" className="py-4 pr-4 text-sm font-medium text-stone-500">
                    <span className="sr-only">Feature</span>
                  </th>
                  {plans.map((p) => (
                    <th key={p.id} scope="col" className="w-1/6 py-4 text-center text-sm font-semibold text-stone-950">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              {comparison.map((section) => (
                <tbody key={section.group}>
                  <tr>
                    <th colSpan={plans.length + 1} scope="colgroup" className="pt-10 pb-3 text-sm font-semibold text-brand-700">
                      {section.group}
                    </th>
                  </tr>
                  {section.rows.map((row) => (
                    <tr key={row.label} className="border-t border-stone-100">
                      <th scope="row" className="py-3.5 pr-4 text-sm font-normal text-stone-700">
                        {row.label}
                      </th>
                      {row.values.map((v, i) => (
                        <td key={i} className="py-3.5 text-center">
                          <Cell value={v} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </Container>
      </section>

      <section className="py-24 sm:py-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <div>
            <SectionHeading eyebrow="FAQ" title="Pricing questions" />
            <ButtonLink href="/demo" variant="secondary" className="mt-6">
              Talk to sales <Arrow />
            </ButtonLink>
          </div>
          <FaqList faqs={faqs} />
        </Container>
      </section>

      <CtaBand
        title="Your first role is on us."
        lead="Publish a job, share your careers page and see complete applications arrive, free. Upgrade when you're ready."
        primary={{ href: "/signup?plan=starter", label: "Start free" }}
        secondary={{ href: "/demo", label: "Book a demo" }}
      />
    </>
  );
}
