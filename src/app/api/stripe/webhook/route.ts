import type Stripe from "stripe";
import { syncCustomer } from "@/lib/billing/sync";
import { getStripe } from "@/lib/billing/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Stripe webhook. Subscribe the endpoint to exactly these events:
 *   checkout.session.completed, checkout.session.async_payment_succeeded,
 *   customer.subscription.created / updated / deleted / paused / resumed,
 *   invoice.paid, invoice.payment_failed,
 *   charge.dispute.created, charge.refunded, radar.early_fraud_warning.created
 *
 * Every subscription-affecting event re-syncs the customer from Stripe, so
 * retries and out-of-order deliveries are harmless. Errors return 500 so Stripe
 * retries; the event is only recorded once handled.
 */

const SYNC_EVENTS = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
]);

const RISK_EVENTS = new Set(["charge.dispute.created", "charge.refunded", "radar.early_fraud_warning.created"]);

const idOf = (v: string | { id: string } | null | undefined) => (typeof v === "string" ? v : (v?.id ?? null));

/** The Stripe customer an event belongs to, found through Stripe's object graph (not metadata). */
async function customerFor(stripe: Stripe, event: Stripe.Event): Promise<string | null> {
  const obj = event.data.object as unknown as Record<string, unknown>;
  switch (event.type) {
    case "charge.dispute.created":
    case "radar.early_fraud_warning.created": {
      const chargeId = idOf(obj.charge as string | { id: string } | null);
      if (!chargeId) return null;
      const charge = await stripe.charges.retrieve(chargeId);
      return idOf(charge.customer);
    }
    default:
      return idOf(obj.customer as string | { id: string } | null);
  }
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !process.env.STRIPE_SECRET_KEY) {
    console.error("Stripe webhook called but STRIPE_WEBHOOK_SECRET / STRIPE_SECRET_KEY are not set");
    return new Response("Billing is not configured", { status: 503 });
  }
  if (!signature) return new Response("Missing signature", { status: 400 });

  const stripe = getStripe();
  let event: Stripe.Event;
  try {
    // The raw body, exactly as sent: re-serialised JSON would fail verification.
    event = await stripe.webhooks.constructEventAsync(await request.text(), signature, secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (!SYNC_EVENTS.has(event.type) && !RISK_EVENTS.has(event.type)) {
    return Response.json({ received: true, ignored: true });
  }

  const admin = createAdminClient();
  try {
    const customerId = await customerFor(stripe, event);
    let orgId: string | null = null;
    if (customerId) {
      orgId = SYNC_EVENTS.has(event.type)
        ? await syncCustomer(stripe, customerId, admin)
        : ((await admin.from("billing_accounts").select("org_id").eq("stripe_customer_id", customerId).maybeSingle()).data?.org_id ??
          null);
    }

    if (RISK_EVENTS.has(event.type)) {
      // Someone needs to act on these: respond to the dispute, check the refund, review the fraud warning.
      const obj = event.data.object as unknown as Record<string, unknown>;
      console.warn(`Stripe ${event.type} for workspace ${orgId ?? "unknown"} (${String(obj.id)})`);
    }

    const obj = event.data.object as unknown as Record<string, unknown>;
    const { error } = await admin.from("stripe_events").upsert(
      {
        id: event.id,
        type: event.type,
        org_id: orgId,
        summary: {
          object_id: typeof obj.id === "string" ? obj.id : null,
          customer: customerId,
          livemode: event.livemode,
          ...(typeof obj.amount === "number" ? { amount: obj.amount, currency: String(obj.currency ?? "") } : {}),
          ...(typeof obj.reason === "string" ? { reason: obj.reason } : {}),
        },
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw error;
  } catch (error) {
    console.error(`Stripe webhook ${event.type} (${event.id}) failed`, error);
    return new Response("Webhook handler failed", { status: 500 });
  }

  return Response.json({ received: true });
}
