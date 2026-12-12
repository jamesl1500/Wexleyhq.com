/**
 * Billing plans as the app understands them. Stripe holds the prices; the app
 * only needs to know which Price IDs mean which plan and what each plan allows.
 * The limits here must match private.plan_limits() in the database, which
 * enforces them. Marketing copy lives in src/lib/marketing/content/pricing.ts.
 */

export type PlanId = "free" | "essentials" | "growth" | "enterprise";
/** Plans sold through Stripe Checkout, cheapest first. */
export type PaidPlanId = "essentials" | "growth";
export type BillingInterval = "month" | "year";

export const PAID_PLANS: readonly PaidPlanId[] = ["essentials", "growth"];

export const PLANS: Record<PlanId, { name: string; maxOpenJobs: number | null; maxSeats: number | null; blurb: string }> = {
  free: { name: "Starter", maxOpenJobs: 1, maxSeats: 3, blurb: "One open role and up to 3 teammates." },
  essentials: { name: "Essentials", maxOpenJobs: 5, maxSeats: 10, blurb: "Up to 5 open jobs and 10 teammates, with scorecards." },
  growth: { name: "Growth", maxOpenJobs: null, maxSeats: null, blurb: "Unlimited jobs and teammates, scorecards and priority support." },
  enterprise: { name: "Enterprise", maxOpenJobs: null, maxSeats: null, blurb: "Custom agreement. Contact us to make changes." },
};

/** What each paid plan's card on the billing page lists. */
export const PLAN_FEATURES: Record<PaidPlanId, string[]> = {
  essentials: [
    "Up to 5 open jobs",
    "Up to 10 teammates, every role",
    "Structured interview scorecards",
    "Custom application questions with autofill",
    "Email support",
  ],
  growth: [
    "Unlimited open jobs",
    "Unlimited teammates, every role",
    "Structured interview scorecards",
    "Custom application questions with autofill",
    "Priority support and guided onboarding",
  ],
};

export type DisplayPrice = { amount: string; note: string };

/** Fallback display prices if Stripe can't be reached. Keep in step with the Prices in Stripe. */
export const PLAN_PRICES: Record<PaidPlanId, Record<BillingInterval, DisplayPrice>> = {
  essentials: {
    month: { amount: "$60", note: "per month" },
    year: { amount: "$45", note: "per month, billed $540 yearly" },
  },
  growth: {
    month: { amount: "$120", note: "per month" },
    year: { amount: "$100", note: "per month, billed $1,200 yearly" },
  },
};

export const TRIAL_DAYS = 14;

/** Subscription statuses that keep a paid plan's features on (past_due: while Stripe retries the card). */
export const ENTITLED_STATUSES = new Set(["active", "trialing", "past_due"]);

export function isPlanId(value: unknown): value is PlanId {
  return value === "free" || value === "essentials" || value === "growth" || value === "enterprise";
}

export function isPaidPlanId(value: unknown): value is PaidPlanId {
  return value === "essentials" || value === "growth";
}

const PRICE_ENV: Record<PaidPlanId, Record<BillingInterval, string>> = {
  essentials: { month: "STRIPE_PRICE_ESSENTIALS_MONTHLY", year: "STRIPE_PRICE_ESSENTIALS_YEARLY" },
  growth: { month: "STRIPE_PRICE_GROWTH_MONTHLY", year: "STRIPE_PRICE_GROWTH_YEARLY" },
};

/** A plan's Stripe Price ID, from the environment. */
export function priceIdFor(plan: PaidPlanId, interval: BillingInterval): string | null {
  const id = process.env[PRICE_ENV[plan][interval]];
  return id && /^price_[A-Za-z0-9]+$/.test(id) ? id : null;
}

/** True when both of a plan's prices are configured. */
export function planHasPrices(plan: PaidPlanId): boolean {
  return Boolean(priceIdFor(plan, "month") && priceIdFor(plan, "year"));
}

/** Which plan a subscription's price grants. Unknown prices grant nothing. */
export function planForPrice(priceId: string | null | undefined): PaidPlanId | null {
  if (!priceId) return null;
  return PAID_PLANS.find((plan) => priceId === priceIdFor(plan, "month") || priceId === priceIdFor(plan, "year")) ?? null;
}

export function describeStatus(status: string | null, cancelAtPeriodEnd: boolean): { label: string; tone: "good" | "warn" | "bad" | "neutral" } {
  if (!status) return { label: "No subscription", tone: "neutral" };
  if (status === "trialing") return { label: cancelAtPeriodEnd ? "Trial, ends without renewing" : "Free trial", tone: cancelAtPeriodEnd ? "warn" : "good" };
  if (status === "active") return cancelAtPeriodEnd ? { label: "Cancels at period end", tone: "warn" } : { label: "Active", tone: "good" };
  if (status === "past_due") return { label: "Payment failed, retrying", tone: "bad" };
  if (status === "unpaid") return { label: "Unpaid", tone: "bad" };
  if (status === "canceled") return { label: "Cancelled", tone: "neutral" };
  if (status === "incomplete") return { label: "Waiting for payment", tone: "warn" };
  if (status === "incomplete_expired") return { label: "Checkout expired", tone: "neutral" };
  if (status === "paused") return { label: "Paused", tone: "warn" };
  return { label: status, tone: "neutral" };
}

/** Postgres errcode the plan-limit triggers raise (program_limit_exceeded). */
export const PLAN_LIMIT_CODE = "53400";

/**
 * A friendly message when a write hit the plan's limit, or null for any other
 * error. The database enforces the limits and its message carries the number
 * ("Your plan allows 5 open jobs"); this adds what to do about it.
 */
export function planLimitMessage(
  error: { code?: string; message?: string; hint?: string } | null | undefined,
  limit: "jobs" | "seats",
): string | null {
  if (error?.code !== PLAN_LIMIT_CODE || error.hint === PLAN_FEATURE_HINT) return null;
  const allows = error.message && /^Your plan allows \d+ [a-z ]+$/.test(error.message) ? `${error.message}.` : "You've reached your plan's limit.";
  return limit === "jobs"
    ? `${allows} Close another job, or upgrade in Settings → Plan & billing.`
    : `${allows} Pending invitations count as seats. Revoke one, or upgrade in Settings → Plan & billing.`;
}

/**
 * Features Starter doesn't include, as the pricing page lists them. Must match
 * private.plan_includes() in the database, which enforces the interviewer role
 * and scorecards. Question autofill is enforced by the parse route.
 */
export type PlanFeature = "interviewer_role" | "scorecards" | "question_autofill";

/** Hint on the 53400 errors raised when a plan doesn't include a feature (limits use "upgrade"). */
export const PLAN_FEATURE_HINT = "plan_feature";

/** Who sees the feature: every plan except Starter. Unknown plans get the free features. */
export function planIncludes(plan: string | null | undefined, feature: PlanFeature): boolean {
  void feature;
  return isPlanId(plan) && plan !== "free";
}

/** Short note for a control that needs a paid plan. */
export const UPGRADE_NOTE = "Essentials and up";

/** A friendly message when a write needed a feature the plan doesn't include, or null for any other error. */
export function planFeatureMessage(error: { code?: string; message?: string; hint?: string } | null | undefined): string | null {
  if (error?.code !== PLAN_LIMIT_CODE || error.hint !== PLAN_FEATURE_HINT) return null;
  const what = error.message?.trim() || "That isn't included in your plan";
  return `${what}. Upgrade to Essentials or higher in Settings → Plan & billing.`;
}
