/**
 * Pricing tiers. PRICES ARE PLACEHOLDERS: confirm before launch.
 * `price` feeds both the page and the SoftwareApplication JSON-LD offers.
 */

export type Plan = {
  id: "starter" | "growth" | "enterprise";
  name: string;
  price: string;
  priceNote: string;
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
    id: "growth",
    name: "Growth",
    price: "$100",
    priceNote: "per month, billed annually",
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

export type ComparisonRow = { label: string; values: [string | boolean, string | boolean, string | boolean] };

export const comparison: { group: string; rows: ComparisonRow[] }[] = [
  {
    group: "Hiring",
    rows: [
      { label: "Open jobs", values: ["1", "Unlimited", "Unlimited"] },
      { label: "Hosted careers page", values: [true, true, true] },
      { label: "Google for Jobs structured data", values: [true, true, true] },
      { label: "Pipeline per job", values: [true, true, true] },
      { label: "Custom application questions", values: [true, true, true] },
    ],
  },
  {
    group: "AI",
    rows: [
      { label: "Resume autofill (PDF & Word)", values: [true, true, true] },
      { label: "Autofill for custom questions", values: [false, true, true] },
      { label: "Field-level AI provenance", values: [true, true, true] },
      { label: "AI scoring or ranking of candidates", values: ["Never", "Never", "Never"] },
    ],
  },
  {
    group: "Team",
    rows: [
      { label: "Team members", values: ["Up to 3", "Unlimited", "Unlimited"] },
      { label: "Interviewer role with scoped access", values: [false, true, true] },
      { label: "Structured scorecards", values: [false, true, true] },
    ],
  },
  {
    group: "Security & support",
    rows: [
      { label: "Row-level security & tenant isolation", values: [true, true, true] },
      { label: "Private resume storage", values: [true, true, true] },
      { label: "Custom careers domain", values: [false, false, true] },
      { label: "Security review & DPA", values: [false, false, true] },
      { label: "Support", values: ["Email", "Priority", "Dedicated manager"] },
    ],
  },
];
