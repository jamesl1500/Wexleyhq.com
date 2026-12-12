import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "./stripe";

/** Subscriptions in these states are over and can't bill again. */
const ENDED = new Set(["canceled", "incomplete_expired"]);

/**
 * End everything that could charge a workspace, right away: open checkouts
 * first, so none can finish afterwards, then every live subscription. Asks
 * Stripe rather than our copy, which may be behind. Throws if anything fails,
 * so the caller never deletes a workspace that's still being billed.
 */
export async function cancelWorkspaceBilling(orgId: string): Promise<void> {
  const { data: account, error } = await createAdminClient()
    .from("billing_accounts")
    .select("stripe_customer_id")
    .eq("org_id", orgId)
    .maybeSingle();
  if (error) throw error;
  if (!account) return;

  const stripe = getStripe();
  const customer = account.stripe_customer_id;
  const open = await stripe.checkout.sessions.list({ customer, status: "open", limit: 100 });
  await Promise.all(open.data.map((s) => stripe.checkout.sessions.expire(s.id)));

  const subs = await stripe.subscriptions.list({ customer, status: "all", limit: 100 });
  for (const sub of subs.data) {
    if (!ENDED.has(sub.status)) await stripe.subscriptions.cancel(sub.id);
  }
}
