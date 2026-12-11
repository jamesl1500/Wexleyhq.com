import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Alert } from "@/components/auth/form";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { ENTITLED_STATUSES, PAID_PLANS, PLANS, PLAN_FEATURES, PLAN_PRICES, TRIAL_DAYS, describeStatus, isPaidPlanId, isPlanId } from "@/lib/billing/plans";
import { billingConfigured, getPlanPrices, planAvailable } from "@/lib/billing/stripe";
import { requireRole } from "@/lib/dashboard/context";
import { getBilling, getOrgSettings } from "@/lib/dashboard/queries";
import { CheckoutReturn, ManageBilling, PlanPicker, type PlanCard } from "./billing-client";

export const metadata = { title: "Plan & billing" };

export default function BillingPage({ searchParams }: PageProps<"/dashboard/settings/billing">) {
  return (
    <Suspense fallback={<Skeleton className="h-[28rem] max-w-4xl rounded-xl" />}>
      <Billing searchParams={searchParams} />
    </Suspense>
  );
}

const TONES = {
  good: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/20",
  bad: "bg-rose-50 text-rose-700 ring-rose-600/20",
  neutral: "bg-stone-100 text-stone-700 ring-stone-500/20",
};

function formatDate(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null;
}

async function Billing({ searchParams }: { searchParams: PageProps<"/dashboard/settings/billing">["searchParams"] }) {
  const { org } = await requireRole("admin", "/dashboard/settings/billing");
  const [settings, billing, prices, params] = await Promise.all([getOrgSettings(org.orgId), getBilling(org.orgId), getPlanPrices(), searchParams]);
  if (!settings) notFound();

  const plan = isPlanId(settings.plan) ? settings.plan : "free";
  const account = billing.account;
  const status = describeStatus(account?.status ?? null, account?.cancel_at_period_end ?? false);
  const configured = billingConfigured();
  const checkout = params.checkout === "success" ? "success" : params.checkout === "cancelled" ? "cancelled" : null;
  const periodEnd = formatDate(account?.current_period_end ?? null);
  const trialEnd = formatDate(account?.trial_end ?? null);
  const subscribed = Boolean(account?.stripe_customer_id && account.status && ENTITLED_STATUSES.has(account.status));
  const cards: PlanCard[] = PAID_PLANS.map((id) => ({
    id,
    name: PLANS[id].name,
    blurb: PLANS[id].blurb,
    features: PLAN_FEATURES[id],
    prices: prices[id] ?? PLAN_PRICES[id],
    available: planAvailable(id),
    recommended: id === "growth",
  }));

  return (
    <div className="max-w-4xl space-y-6">
      {checkout && <CheckoutReturn outcome={checkout} />}

      {account?.status === "past_due" && (
        <Alert>
          Your last payment didn&apos;t go through. Stripe will retry the card; update your payment method to keep your plan.
        </Alert>
      )}

      <Card className="animate-fade-up p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-stone-500 uppercase">Current plan</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-stone-950">{PLANS[plan].name}</p>
            <p className="mt-1 text-sm text-stone-600">{PLANS[plan].blurb}</p>
          </div>
          {account?.status && (
            <span className={cx("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset", TONES[status.tone])}>
              {status.label}
            </span>
          )}
        </div>

        {account?.status === "trialing" && trialEnd && (
          <p className="mt-4 text-sm text-stone-700">
            Your free trial ends on <span className="font-medium">{trialEnd}</span>.
            {account.cancel_at_period_end ? " You'll move back to Starter then." : " Your card is charged then unless you cancel."}
          </p>
        )}
        {account?.status === "active" && periodEnd && (
          <p className="mt-4 text-sm text-stone-700">
            {account.cancel_at_period_end ? `${PLANS[plan].name} ends on ` : "Renews on "}
            <span className="font-medium">{periodEnd}</span>
            {account.billing_interval ? ` · billed ${account.billing_interval === "year" ? "yearly" : "monthly"}` : ""}.
          </p>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Meter label="Open jobs" used={billing.usage.openJobs} max={billing.usage.maxOpenJobs} />
          <Meter label="Seats (members and pending invites)" used={billing.usage.seatsUsed} max={billing.usage.maxSeats} delay={80} />
        </div>

        {account && configured && plan !== "enterprise" && (
          <div className="mt-6 border-t border-stone-100 pt-5">
            <ManageBilling canChangePlan={subscribed} />
          </div>
        )}
      </Card>

      {plan !== "enterprise" && (
        <PlanPicker
          plans={cards}
          current={isPaidPlanId(plan) ? plan : null}
          subscribed={subscribed}
          trialDays={account?.has_subscribed ? 0 : TRIAL_DAYS}
        />
      )}

      {plan === "enterprise" && (
        <Card className="animate-fade-up p-6 [animation-delay:120ms]">
          <p className="text-sm text-stone-700">Your workspace is on a custom agreement. Contact your account manager to change it.</p>
        </Card>
      )}

      <p className="text-xs text-stone-500">
        Payments are processed by Stripe. Invoices, receipts and your payment method live in the billing portal.
      </p>
    </div>
  );
}

function Meter({ label, used, max, delay = 0 }: { label: string; used: number; max: number | null; delay?: number }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const full = max !== null && used >= max;
  return (
    <div className="rounded-lg bg-stone-50 p-4 ring-1 ring-stone-200/70">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm text-stone-600">{label}</p>
        <p className="text-sm font-semibold text-stone-900 tabular-nums">
          {used}
          <span className="font-normal text-stone-500"> / {max ?? "Unlimited"}</span>
        </p>
      </div>
      {max !== null && (
        <>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-stone-200"
            role="meter"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={used}
          >
            <div
              className={cx("h-full origin-left animate-grow-x rounded-full", full ? "bg-amber-500" : "bg-brand-600")}
              style={{ width: `${Math.max(pct, used > 0 ? 4 : 0)}%`, animationDelay: `${delay}ms` }}
            />
          </div>
          {full && <p className="mt-2 text-xs font-medium text-amber-800">Limit reached. Upgrade to add more.</p>}
        </>
      )}
    </div>
  );
}
