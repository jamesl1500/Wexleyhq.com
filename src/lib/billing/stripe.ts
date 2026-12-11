import "server-only";
import Stripe from "stripe";
import { cache } from "react";
import { PAID_PLANS, planHasPrices, priceIdFor, type BillingInterval, type DisplayPrice, type PaidPlanId } from "./plans";

let client: Stripe | null = null;

/** True when the Stripe key and at least one paid plan's prices are configured. */
export function billingConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && PAID_PLANS.some(planHasPrices));
}

/** True when this plan can be bought: Stripe is configured and the plan has both prices. */
export function planAvailable(plan: PaidPlanId): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && planHasPrices(plan));
}

/**
 * The server's Stripe client. Use a restricted key (rk_…) with only the
 * permissions this app needs (see the README): Customers, Checkout Sessions and
 * Customer portal (write); Subscriptions, Prices and Charges (read).
 */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key, { appInfo: { name: "Wexley" }, maxNetworkRetries: 2 });
  return client;
}

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
}

/**
 * The paid plans' prices as Stripe has them, for the billing page, shown per
 * month. Plans that aren't configured or can't be read are left out, and the
 * page falls back to PLAN_PRICES.
 */
export const getPlanPrices = cache(async (): Promise<Partial<Record<PaidPlanId, Record<BillingInterval, DisplayPrice>>>> => {
  if (!process.env.STRIPE_SECRET_KEY) return {};
  const stripe = getStripe();
  const entries = await Promise.all(
    PAID_PLANS.filter(planHasPrices).map(async (plan) => {
      try {
        const [month, year] = await Promise.all([
          stripe.prices.retrieve(priceIdFor(plan, "month")!),
          stripe.prices.retrieve(priceIdFor(plan, "year")!),
        ]);
        if (month.unit_amount == null || year.unit_amount == null) return null;
        const prices: Record<BillingInterval, DisplayPrice> = {
          month: { amount: money(month.unit_amount, month.currency), note: "per month" },
          year: {
            amount: money(Math.round(year.unit_amount / 12), year.currency),
            note: `per month, billed ${money(year.unit_amount, year.currency)} yearly`,
          },
        };
        return [plan, prices] as const;
      } catch (error) {
        console.error(`could not load Stripe prices for ${plan}`, error);
        return null;
      }
    }),
  );
  return Object.fromEntries(entries.filter((e) => e !== null));
});
