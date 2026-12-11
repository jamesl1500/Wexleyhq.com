import "server-only";
import type Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";
import { ENTITLED_STATUSES, planForPrice, type PlanId } from "./plans";

type Admin = ReturnType<typeof createAdminClient>;
type BillingUpdate = Database["public"]["Tables"]["billing_accounts"]["Update"];

const toIso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null);

/** The subscription that decides the plan: an entitled one if any, otherwise the newest. */
export function pickSubscription(subs: Stripe.Subscription[]): Stripe.Subscription | null {
  const entitled = subs.filter((s) => ENTITLED_STATUSES.has(s.status));
  const pool = entitled.length ? entitled : subs;
  return [...pool].sort((a, b) => b.created - a.created)[0] ?? null;
}

/** What a subscription means for the workspace. */
export function entitlementFor(sub: Stripe.Subscription | null): { plan: PlanId; row: BillingUpdate } {
  if (!sub) {
    return {
      plan: "free",
      row: { stripe_subscription_id: null, status: null, price_id: null, billing_interval: null, current_period_end: null, cancel_at_period_end: false, trial_end: null },
    };
  }
  const item = sub.items.data[0];
  const priceId = item?.price.id ?? null;
  const interval = item?.price.recurring?.interval;
  const granted = ENTITLED_STATUSES.has(sub.status) ? planForPrice(priceId) : null;
  return {
    plan: granted ?? "free",
    row: {
      stripe_subscription_id: sub.id,
      status: sub.status,
      price_id: priceId,
      billing_interval: interval === "month" || interval === "year" ? interval : null,
      // Billing periods live on the subscription item in current API versions.
      current_period_end: toIso(item?.current_period_end),
      cancel_at_period_end: sub.cancel_at_period_end || sub.cancel_at !== null,
      trial_end: toIso(sub.trial_end),
      has_subscribed: true,
    },
  };
}

/**
 * Re-read a customer's subscriptions from Stripe and store the result. Always
 * fetching the current state (instead of trusting the event payload) makes
 * repeated webhook deliveries harmless, and apply_billing_sync() drops any sync
 * that read Stripe before the one already stored, so concurrent or out-of-order
 * syncs can't overwrite newer state with older.
 * Returns the workspace id, or null if the customer isn't one of ours.
 */
export async function syncCustomer(stripe: Stripe, customerId: string, admin: Admin = createAdminClient()): Promise<string | null> {
  const { data: account, error } = await admin
    .from("billing_accounts")
    .select("org_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  if (error) throw error;
  if (!account) return null;

  // Taken before the read: a sync that started later saw at least this much.
  const fetchedAt = new Date().toISOString();
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
  const { plan, row } = entitlementFor(pickSubscription(subs.data));

  const { data: orgId, error: syncError } = await admin.rpc("apply_billing_sync", {
    p_customer: customerId,
    p_fetched_at: fetchedAt,
    p_account: row,
    p_plan: plan,
  });
  if (syncError) throw syncError;
  return orgId ?? account.org_id;
}
