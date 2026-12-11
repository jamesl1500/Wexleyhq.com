"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { appOrigin } from "@/lib/auth/create-invites";
import { actionContext } from "@/lib/dashboard/context";
import { ENTITLED_STATUSES, PLANS, TRIAL_DAYS, isPaidPlanId, priceIdFor } from "@/lib/billing/plans";
import { billingConfigured, getStripe, planAvailable } from "@/lib/billing/stripe";
import { syncCustomer } from "@/lib/billing/sync";
import { createAdminClient } from "@/lib/supabase/admin";

export type BillingActionResult = { error?: string };

/** Subscriptions that block starting another one (incomplete: payment still in progress). */
const LIVE_STATUSES = new Set([...ENTITLED_STATUSES, "incomplete", "unpaid", "paused"]);

const NOT_CONFIGURED = "Billing isn't set up yet. Add the Stripe keys to the server environment.";

function randomLetters(n: number) {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => letters[b % 26]).join("");
}

/**
 * The workspace's Stripe customer, created on first use. billing_accounts is
 * server-written only (RLS allows admins to read it), so this uses the admin
 * client after the caller's role has been checked.
 */
async function ensureCustomer(org: { orgId: string; orgName: string }, email: string) {
  const admin = createAdminClient();
  const existing = await admin.from("billing_accounts").select("*").eq("org_id", org.orgId).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) return existing.data;

  const customer = await getStripe().customers.create(
    { name: org.orgName, email, metadata: { org_id: org.orgId } },
    // Two quick clicks create one customer, not two.
    { idempotencyKey: `wexley-customer-${org.orgId}` },
  );
  const { error } = await admin
    .from("billing_accounts")
    .upsert({ org_id: org.orgId, stripe_customer_id: customer.id }, { onConflict: "org_id", ignoreDuplicates: true });
  if (error) throw error;
  const { data, error: readError } = await admin.from("billing_accounts").select("*").eq("org_id", org.orgId).single();
  if (readError) throw readError;
  return data;
}

/** Start Stripe Checkout for a paid plan. Owners and admins only. */
export async function startCheckout(plan: unknown, interval: unknown): Promise<BillingActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (!isPaidPlanId(plan)) return { error: "Choose a plan." };
  if (interval !== "month" && interval !== "year") return { error: "Choose monthly or yearly billing." };
  if (!planAvailable(plan)) return { error: billingConfigured() ? `${PLANS[plan].name} isn't available yet.` : NOT_CONFIGURED };
  const price = priceIdFor(plan, interval)!;

  let url: string | null;
  try {
    const account = await ensureCustomer(ctx.org, ctx.user.email);
    const stripe = getStripe();
    // Ask Stripe, not our copy: the webhook may not have synced a checkout that
    // just finished in another tab.
    const subs = await stripe.subscriptions.list({ customer: account.stripe_customer_id, status: "all", limit: 20 });
    if (subs.data.some((sub) => LIVE_STATUSES.has(sub.status))) {
      return { error: "This workspace already has a subscription. Use “Change plan” to switch." };
    }
    const trial = !account.has_subscribed && subs.data.length === 0;
    // Only the newest checkout can be completed, so two tabs can't start two subscriptions.
    const open = await stripe.checkout.sessions.list({ customer: account.stripe_customer_id, status: "open", limit: 10 });
    await Promise.all(open.data.map((s) => stripe.checkout.sessions.expire(s.id)));

    const origin = await appOrigin();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: account.stripe_customer_id,
      client_reference_id: ctx.org.orgId,
      line_items: [{ price, quantity: 1 }],
      // No payment_method_types: Stripe shows the methods enabled in the Dashboard.
      subscription_data: {
        ...(trial ? { trial_period_days: TRIAL_DAYS } : {}),
        metadata: { org_id: ctx.org.orgId, plan },
      },
      allow_promotion_codes: true,
      billing_address_collection: "auto",
      customer_update: { name: "auto", address: "auto" },
      integration_identifier: `wexley-${plan}-${randomLetters(8)}`,
      success_url: `${origin}/dashboard/settings/billing?checkout=success`,
      cancel_url: `${origin}/dashboard/settings/billing?checkout=cancelled`,
    });
    url = session.url;
  } catch (error) {
    console.error("start checkout failed", error);
    return { error: "We couldn't open checkout. Please try again." };
  }
  if (!url) return { error: "We couldn't open checkout. Please try again." };
  redirect(url);
}

/** Stripe's customer portal: change card, see invoices, cancel. */
export async function openBillingPortal(): Promise<BillingActionResult> {
  return portal(false);
}

/**
 * Switch between paid plans or billing intervals. Opens the portal straight on
 * its plan-change screen; Stripe prorates the change and the webhook updates
 * the plan here.
 */
export async function changePlan(): Promise<BillingActionResult> {
  return portal(true);
}

async function portal(switchPlan: boolean): Promise<BillingActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (!billingConfigured()) return { error: NOT_CONFIGURED };

  let url: string;
  try {
    const { data: account } = await createAdminClient()
      .from("billing_accounts")
      .select("stripe_customer_id, stripe_subscription_id, status")
      .eq("org_id", ctx.org.orgId)
      .maybeSingle();
    if (!account) return { error: "There's no billing account yet. Start a subscription first." };
    const canSwitch = account.stripe_subscription_id && account.status && ENTITLED_STATUSES.has(account.status);
    if (switchPlan && !canSwitch) return { error: "There's no active subscription to change. Choose a plan below." };
    const returnUrl = `${await appOrigin()}/dashboard/settings/billing`;
    const session = await getStripe().billingPortal.sessions.create({
      customer: account.stripe_customer_id,
      return_url: returnUrl,
      ...(switchPlan
        ? {
            flow_data: {
              type: "subscription_update" as const,
              subscription_update: { subscription: account.stripe_subscription_id! },
              after_completion: { type: "redirect" as const, redirect: { return_url: `${returnUrl}?checkout=success` } },
            },
          }
        : {}),
    });
    url = session.url;
  } catch (error) {
    console.error("open billing portal failed", error);
    return { error: "We couldn't open the billing portal. Please try again." };
  }
  redirect(url);
}

/**
 * Re-read the subscription from Stripe. The webhook is what keeps billing in
 * sync; this only speeds up the page after returning from checkout.
 */
export async function refreshBilling(): Promise<BillingActionResult> {
  const ctx = await actionContext("admin");
  if ("error" in ctx) return ctx;
  if (!billingConfigured()) return { error: NOT_CONFIGURED };
  try {
    const { data: account } = await createAdminClient()
      .from("billing_accounts")
      .select("stripe_customer_id")
      .eq("org_id", ctx.org.orgId)
      .maybeSingle();
    if (account) await syncCustomer(getStripe(), account.stripe_customer_id);
  } catch (error) {
    console.error("refresh billing failed", error);
    return { error: "We couldn't reach Stripe. Please try again." };
  }
  refresh();
  return {};
}
