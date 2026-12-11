/**
 * Pricing tiers. Keep prices in step with the Stripe Prices and src/lib/billing/plans.ts.
 * `price` feeds both the page and the SoftwareApplication JSON-LD offers.
 */

export type Plan = {
  id: "starter" | "essentials" | "growth" | "enterprise";
  name: string;
  price: string;
  priceNote: string;
  /** Month-to-month price, shown under the annual one. */
  monthly?: string;
  /** Numeric price for structured data; empty for custom pricing. */
  ldPrice: string;
  blurb: string;
  cta: { label: string; href: string };
  highlighted?: boolean;
  features: string[];
};

export const plans: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: "Free",
    priceNote: "forever, for one open role",
    ldPrice: "0",
    blurb: "For founders making their first hires.",
    cta: { label: "Start free", href: "/signup?plan=starter" },
    features: [
      "1 open job at a time",
      "Hosted careers page",
      "Resume autofill with Claude",
      "Default hiring pipeline",
      "Up to 3 team members",
      "Email support",
    ],
  },
  {
    id: "essentials",
    name: "Essentials",
    price: "$45",
    priceNote: "per month, billed annually",
    monthly: "or $60 billed monthly",
    ldPrice: "45",
    blurb: "For small businesses hiring for a few roles at a time.",
    cta: { label: "Start 14-day trial", href: "/signup?plan=essentials" },
    features: [
      "Up to 5 open jobs",
      "Up to 10 team members",
      "Recruiter, hiring manager & interviewer roles",
      "Structured interview scorecards",
      "Custom application questions with autofill",
      "Email support",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    price: "$100",
    priceNote: "per month, billed annually",
    monthly: "or $120 billed monthly",
    ldPrice: "100",
    blurb: "For teams hiring across several roles and departments.",
    cta: { label: "Start 14-day trial", href: "/signup?plan=growth" },
    highlighted: true,
    features: [
      "Unlimited open jobs",
      "Unlimited team members",
      "Recruiter, hiring manager & interviewer roles",
      "Structured interview scorecards",
      "Custom application questions with autofill",
      "Guided onboarding",
      "Priority support",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "Custom",
    priceNote: "annual agreement",
    ldPrice: "",
    blurb: "For high-volume and security-conscious organizations.",
    cta: { label: "Talk to sales", href: "/demo?plan=enterprise" },
    features: [
      "Everything in Growth",
      "Custom careers domain",
      "Security review & DPA",
      "SSO / SAML (coming soon)",
      "Volume-based pricing",
      "Dedicated success manager",
    ],
  },
];

type Cell = string | boolean;
/** One value per plan, in the order of `plans`: Starter, Essentials, Growth, Enterprise. */
export type ComparisonRow = { label: string; values: [Cell, Cell, Cell, Cell] };

export const comparison: { group: string; rows: ComparisonRow[] }[] = [
  {
    group: "Hiring",
    rows: [
      { label: "Open jobs", values: ["1", "Up to 5", "Unlimited", "Unlimited"] },
      { label: "Hosted careers page", values: [true, true, true, true] },
      { label: "Google for Jobs structured data", values: [true, true, true, true] },
      { label: "Pipeline per job", values: [true, true, true, true] },
      { label: "Custom application questions", values: [true, true, true, true] },
    ],
  },
  {
    group: "AI",
    rows: [
      { label: "Resume autofill (PDF & Word)", values: [true, true, true, true] },
      { label: "Autofill for custom questions", values: [false, true, true, true] },
      { label: "Field-level AI provenance", values: [true, true, true, true] },
      { label: "AI scoring or ranking of candidates", values: ["Never", "Never", "Never", "Never"] },
    ],
  },
  {
    group: "Team",
    rows: [
      { label: "Team members", values: ["Up to 3", "Up to 10", "Unlimited", "Unlimited"] },
      { label: "Interviewer role with scoped access", values: [false, true, true, true] },
      { label: "Structured scorecards", values: [false, true, true, true] },
    ],
  },
  {
    group: "Security & support",
    rows: [
      { label: "Row-level security & tenant isolation", values: [true, true, true, true] },
      { label: "Private resume storage", values: [true, true, true, true] },
      { label: "Custom careers domain", values: [false, false, false, true] },
      { label: "Security review & DPA", values: [false, false, false, true] },
      { label: "Support", values: ["Email", "Email", "Priority", "Dedicated manager"] },
    ],
  },
];
