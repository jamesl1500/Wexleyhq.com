import type Stripe from "stripe";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../test/mocks";
import { entitlementFor, pickSubscription, syncCustomer } from "./sync";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));

const ORG = "0b6b8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

function sub(overrides: Partial<Record<string, unknown>> = {}, price = "price_m", interval = "month"): Stripe.Subscription {
  return {
    id: "sub_1",
    status: "active",
    created: 100,
    cancel_at_period_end: false,
    cancel_at: null,
    trial_end: null,
    items: { data: [{ price: { id: price, recurring: { interval } }, current_period_end: 1_800_000_000 }] },
    ...overrides,
  } as unknown as Stripe.Subscription;
}

beforeEach(() => {
  vi.stubEnv("STRIPE_PRICE_GROWTH_MONTHLY", "price_m");
  vi.stubEnv("STRIPE_PRICE_GROWTH_YEARLY", "price_y");
  vi.stubEnv("STRIPE_PRICE_ESSENTIALS_MONTHLY", "price_em");
  vi.stubEnv("STRIPE_PRICE_ESSENTIALS_YEARLY", "price_ey");
});

describe("pickSubscription", () => {
  it("prefers an entitled subscription over a newer cancelled one", () => {
    const live = sub({ id: "sub_live", created: 1 });
    const dead = sub({ id: "sub_dead", status: "canceled", created: 9 });
    expect(pickSubscription([dead, live])?.id).toBe("sub_live");
  });

  it("otherwise takes the newest", () => {
    expect(pickSubscription([sub({ id: "a", status: "canceled", created: 1 }), sub({ id: "b", status: "canceled", created: 2 })])?.id).toBe("b");
    expect(pickSubscription([])).toBeNull();
  });
});

describe("entitlementFor", () => {
  it("grants Growth for an active Growth price", () => {
    const { plan, row } = entitlementFor(sub());
    expect(plan).toBe("growth");
    expect(row).toMatchObject({
      status: "active",
      price_id: "price_m",
      billing_interval: "month",
      current_period_end: new Date(1_800_000_000_000).toISOString(),
      cancel_at_period_end: false,
      has_subscribed: true,
    });
  });

  it("keeps Growth while past_due, drops it when unpaid or cancelled", () => {
    expect(entitlementFor(sub({ status: "past_due" })).plan).toBe("growth");
    expect(entitlementFor(sub({ status: "unpaid" })).plan).toBe("free");
    expect(entitlementFor(sub({ status: "canceled" })).plan).toBe("free");
  });

  it("grants Essentials for an Essentials price", () => {
    expect(entitlementFor(sub({}, "price_ey", "year"))).toMatchObject({ plan: "essentials", row: { billing_interval: "year" } });
  });

  it("grants nothing for prices it doesn't know", () => {
    expect(entitlementFor(sub({}, "price_other")).plan).toBe("free");
  });

  it("treats a scheduled cancellation as cancelling", () => {
    expect(entitlementFor(sub({ cancel_at: 1_900_000_000 })).row.cancel_at_period_end).toBe(true);
  });

  it("clears the subscription when there is none", () => {
    expect(entitlementFor(null)).toMatchObject({ plan: "free", row: { status: null, stripe_subscription_id: null } });
  });
});

describe("syncCustomer", () => {
  const stripe = (subs: Stripe.Subscription[]) =>
    ({ subscriptions: { list: vi.fn().mockResolvedValue({ data: subs }) } }) as unknown as Stripe;

  it("stores the subscription and sets the plan, never touching Enterprise", async () => {
    const db = createQueryMock({ billing_accounts: [{ data: { org_id: ORG } }, { data: null }], organizations: { data: null } });
    const client = stripe([sub()]);
    expect(await syncCustomer(client, "cus_1", db as never)).toBe(ORG);
    expect(client.subscriptions.list).toHaveBeenCalledWith({ customer: "cus_1", status: "all", limit: 20 });
    expect(db.calls[1].ops[0][0]).toBe("update");
    expect(db.calls[2].ops).toEqual([
      ["update", [{ plan: "growth" }]],
      ["eq", ["id", ORG]],
      ["neq", ["plan", "enterprise"]],
    ]);
  });

  it("ignores customers that aren't ours", async () => {
    const db = createQueryMock();
    const client = stripe([]);
    expect(await syncCustomer(client, "cus_unknown", db as never)).toBeNull();
    expect(client.subscriptions.list).not.toHaveBeenCalled();
  });
});
