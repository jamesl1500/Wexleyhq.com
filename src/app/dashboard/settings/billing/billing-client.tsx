"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Alert } from "@/components/auth/form";
import { useToast } from "@/components/dashboard/toast";
import { cx } from "@/components/marketing/ui";
import { track } from "@/lib/analytics";
import type { BillingInterval, DisplayPrice, PaidPlanId } from "@/lib/billing/plans";
import { changePlan, openBillingPortal, refreshBilling, startCheckout } from "../../actions/billing";

/** After Stripe Checkout or a plan change: pull the subscription now rather than waiting for the webhook. */
export function CheckoutReturn({ outcome }: { outcome: "success" | "cancelled" }) {
  const router = useRouter();
  const toast = useToast();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (outcome === "cancelled") {
      toast.show({ message: "Checkout cancelled. Nothing was charged." });
    } else {
      track("checkout_complete");
      void refreshBilling().then((res) => {
        toast.show({ message: res.error ? "Payment received. Your plan will update in a moment." : "Your plan is updated 🎉" });
      });
    }
    router.replace("/dashboard/settings/billing", { scroll: false });
  }, [outcome, router, toast]);

  return null;
}

function usePortalAction(action: () => Promise<{ error?: string }>) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    start(async () => {
      setError(null);
      const res = await action();
      if (res?.error) setError(res.error);
    });
  return { pending, error, run };
}

export function ManageBilling({ canChangePlan }: { canChangePlan: boolean }) {
  const portal = usePortalAction(openBillingPortal);
  const change = usePortalAction(changePlan);
  const error = portal.error ?? change.error;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-stone-600">Update your card, download invoices, or cancel.</p>
      <div className="flex gap-2">
        {canChangePlan && (
          <button
            type="button"
            disabled={change.pending}
            onClick={change.run}
            className="inline-flex h-10 items-center rounded-lg bg-white px-4 text-sm font-medium text-stone-900 shadow-sm ring-1 ring-stone-300 transition hover:bg-stone-50 disabled:opacity-60"
          >
            {change.pending ? "Opening…" : "Change plan"}
          </button>
        )}
        <button
          type="button"
          disabled={portal.pending}
          onClick={portal.run}
          className="inline-flex h-10 items-center rounded-lg bg-white px-4 text-sm font-medium text-stone-900 shadow-sm ring-1 ring-stone-300 transition hover:bg-stone-50 disabled:opacity-60"
        >
          {portal.pending ? "Opening…" : "Manage billing ↗"}
        </button>
      </div>
      {error && (
        <div className="w-full">
          <Alert>{error}</Alert>
        </div>
      )}
    </div>
  );
}

export type PlanCard = {
  id: PaidPlanId;
  name: string;
  blurb: string;
  features: string[];
  prices: Record<BillingInterval, DisplayPrice>;
  available: boolean;
  recommended?: boolean;
};

/**
 * The paid plans side by side with one monthly/yearly switch. Without a
 * subscription each card opens Checkout; with one, switching goes through the
 * portal's plan-change screen so Stripe prorates it.
 */
export function PlanPicker({
  plans,
  current,
  subscribed,
  trialDays,
}: {
  plans: PlanCard[];
  /** The workspace's plan, if it's one of these. */
  current: PaidPlanId | null;
  /** Has an active (entitled) subscription to switch. */
  subscribed: boolean;
  trialDays: number;
}) {
  const [interval, setBillingInterval] = useState<BillingInterval>("year");
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<PaidPlanId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = (plan: PaidPlanId) =>
    start(async () => {
      setError(null);
      setBusy(plan);
      if (!subscribed) track("begin_checkout", { plan, interval });
      const res = subscribed ? await changePlan() : await startCheckout(plan, interval);
      if (res?.error) setError(res.error);
      setBusy(null);
    });

  return (
    <section className="animate-fade-up [animation-delay:120ms]" aria-labelledby="plans-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="plans-heading" className="text-base font-semibold text-stone-950">
            {current ? "Plans" : "Upgrade your workspace"}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {trialDays && !subscribed ? `Every plan starts with a ${trialDays}-day free trial. Cancel anytime.` : "Switch plans anytime; Stripe prorates the difference."}
          </p>
        </div>
        <div role="radiogroup" aria-label="Billing interval" className="relative grid w-56 grid-cols-2 rounded-lg bg-stone-100 p-1 text-sm">
          <span
            aria-hidden="true"
            className={cx(
              "absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-white shadow-sm transition-transform duration-200",
              interval === "year" && "translate-x-full",
            )}
          />
          {(["month", "year"] as const).map((i) => (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={interval === i}
              onClick={() => setBillingInterval(i)}
              className={cx("relative z-10 rounded-md py-1.5 font-medium transition-colors", interval === i ? "text-stone-950" : "text-stone-500")}
            >
              {i === "month" ? "Monthly" : "Yearly"}
              {i === "year" && <span className="ml-1 text-xs text-emerald-700">save</span>}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}

      <div className="stagger mt-5 grid gap-4 md:grid-cols-2">
        {plans.map((plan) => {
          const isCurrent = plan.id === current;
          const price = plan.prices[interval];
          const label = buttonLabel(plan.name, isCurrent, subscribed, trialDays);
          return (
            <div
              key={plan.id}
              className={cx(
                "relative flex animate-fade-up flex-col overflow-hidden rounded-xl bg-white p-6 transition-shadow hover:shadow-md",
                plan.recommended && !isCurrent ? "ring-2 ring-brand-600" : "ring-1 ring-stone-200",
              )}
            >
              {plan.recommended && !isCurrent && (
                <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-20 size-48 rounded-full bg-brand-100/60 blur-3xl" />
              )}
              <div className="relative flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold tracking-tight text-stone-950">{plan.name}</h3>
                {isCurrent ? (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">Current</span>
                ) : (
                  plan.recommended && <span className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs font-medium text-white">Most popular</span>
                )}
              </div>
              <p className="relative mt-1 text-sm text-stone-600">{plan.blurb}</p>
              <div className="relative mt-5" aria-live="polite">
                <p key={interval} className="animate-fade-in text-4xl font-semibold tracking-tight text-stone-950 tabular-nums">
                  {price.amount}
                </p>
                <p className="mt-1 text-sm text-stone-500">{price.note}</p>
              </div>
              <ul className="relative mt-5 flex-1 space-y-2.5">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2.5 text-sm text-stone-700">
                    <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-brand-600" fill="none" aria-hidden="true">
                      <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={isCurrent || !plan.available || pending}
                onClick={() => choose(plan.id)}
                className={cx(
                  "relative mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100",
                  plan.recommended && !isCurrent
                    ? "bg-brand-600 text-white shadow-sm hover:bg-brand-700"
                    : "bg-white text-stone-900 ring-1 ring-stone-300 hover:bg-stone-50",
                )}
              >
                {busy === plan.id ? (subscribed ? "Opening…" : "Opening checkout…") : label}
              </button>
              {!plan.available && !isCurrent && <p className="relative mt-2 text-center text-xs text-amber-800">Not configured on this server yet.</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function buttonLabel(name: string, isCurrent: boolean, subscribed: boolean, trialDays: number) {
  if (isCurrent) return "Current plan";
  if (subscribed) return `Switch to ${name}`;
  if (trialDays) return `Start ${trialDays}-day free trial`;
  return `Choose ${name}`;
}
