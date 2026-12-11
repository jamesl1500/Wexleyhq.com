import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock, redirectOf } from "../../../../test/mocks";
import { ORG_A, asRole, mocks, resetState, state } from "../../../../test/dashboard";

const h = vi.hoisted(() => ({
  admin: null as unknown as ReturnType<typeof import("../../../../test/mocks").createQueryMock>,
  stripe: {
    customers: { create: vi.fn() },
    checkout: { sessions: { create: vi.fn(), list: vi.fn(), expire: vi.fn() } },
    subscriptions: { list: vi.fn() },
    billingPortal: { sessions: { create: vi.fn() } },
  },
  sync: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));
vi.mock("@/lib/billing/stripe", async () => {
  const { planHasPrices } = await import("@/lib/billing/plans");
  return {
    billingConfigured: () => Boolean(process.env.STRIPE_SECRET_KEY),
    planAvailable: (plan: "essentials" | "growth") => Boolean(process.env.STRIPE_SECRET_KEY) && planHasPrices(plan),
    getStripe: () => h.stripe,
  };
});
vi.mock("@/lib/billing/sync", () => ({ syncCustomer: h.sync }));

const { changePlan, openBillingPortal, refreshBilling, startCheckout } = await import("./billing");

const ACCOUNT = { org_id: ORG_A, stripe_customer_id: "cus_1", status: null, has_subscribed: false };

beforeEach(() => {
  resetState();
  asRole("admin");
  vi.stubEnv("STRIPE_SECRET_KEY", "rk_test_x");
  vi.stubEnv("STRIPE_PRICE_GROWTH_MONTHLY", "price_m");
  vi.stubEnv("STRIPE_PRICE_GROWTH_YEARLY", "price_y");
  vi.stubEnv("STRIPE_PRICE_ESSENTIALS_MONTHLY", "price_em");
  vi.stubEnv("STRIPE_PRICE_ESSENTIALS_YEARLY", "price_ey");
  h.admin = createQueryMock({ billing_accounts: { data: ACCOUNT } });
  h.stripe.customers.create.mockReset().mockResolvedValue({ id: "cus_new" });
  h.stripe.checkout.sessions.create.mockReset().mockResolvedValue({ url: "https://checkout.stripe.test/s" });
  h.stripe.checkout.sessions.list.mockReset().mockResolvedValue({ data: [] });
  h.stripe.checkout.sessions.expire.mockReset().mockResolvedValue({});
  h.stripe.subscriptions.list.mockReset().mockResolvedValue({ data: [] });
  h.stripe.billingPortal.sessions.create.mockReset().mockResolvedValue({ url: "https://billing.stripe.test/p" });
  h.sync.mockReset();
});

describe("startCheckout", () => {
  it("opens subscription checkout with a first-time trial", async () => {
    expect(await redirectOf(startCheckout("growth", "year"))).toBe("https://checkout.stripe.test/s");
    const params = h.stripe.checkout.sessions.create.mock.calls[0][0];
    expect(params).toMatchObject({
      mode: "subscription",
      customer: "cus_1",
      client_reference_id: ORG_A,
      line_items: [{ price: "price_y", quantity: 1 }],
      subscription_data: { trial_period_days: 14, metadata: { org_id: ORG_A, plan: "growth" } },
      success_url: "https://app.test/dashboard/settings/billing?checkout=success",
    });
    expect(params).not.toHaveProperty("payment_method_types");
    expect(params.integration_identifier).toMatch(/^wexley-growth-[a-z]{8}$/);
  });

  it("sells Essentials at its own price", async () => {
    await redirectOf(startCheckout("essentials", "month"));
    const params = h.stripe.checkout.sessions.create.mock.calls[0][0];
    expect(params.line_items).toEqual([{ price: "price_em", quantity: 1 }]);
    expect(params.integration_identifier).toMatch(/^wexley-essentials-[a-z]{8}$/);
  });

  it("refuses unknown plans and plans without prices", async () => {
    expect((await startCheckout("enterprise", "month")).error).toBe("Choose a plan.");
    vi.stubEnv("STRIPE_PRICE_ESSENTIALS_YEARLY", "");
    expect((await startCheckout("essentials", "year")).error).toMatch(/Essentials isn't available/);
    expect(h.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("doesn't repeat the trial", async () => {
    h.admin = createQueryMock({ billing_accounts: { data: { ...ACCOUNT, has_subscribed: true, status: "canceled" } } });
    await redirectOf(startCheckout("growth", "month"));
    expect(h.stripe.checkout.sessions.create.mock.calls[0][0].subscription_data).not.toHaveProperty("trial_period_days");
  });

  it("creates the Stripe customer once, idempotently", async () => {
    h.admin = createQueryMock({ billing_accounts: [{ data: null }, { data: null }, { data: { ...ACCOUNT, stripe_customer_id: "cus_new" } }] });
    await redirectOf(startCheckout("growth", "month"));
    expect(h.stripe.customers.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Harbor", metadata: { org_id: ORG_A } }),
      { idempotencyKey: `wexley-customer-${ORG_A}` },
    );
    expect(h.stripe.checkout.sessions.create.mock.calls[0][0].customer).toBe("cus_new");
  });

  it("refuses a second subscription, even before the webhook has synced it", async () => {
    h.stripe.subscriptions.list.mockResolvedValue({ data: [{ status: "trialing" }] });
    expect((await startCheckout("growth", "month")).error).toMatch(/already has a subscription/);
    h.stripe.subscriptions.list.mockResolvedValue({ data: [{ status: "incomplete" }] });
    expect((await startCheckout("growth", "month")).error).toMatch(/already has a subscription/);
    expect(h.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });

  it("gives no trial to a customer who has subscribed before", async () => {
    h.stripe.subscriptions.list.mockResolvedValue({ data: [{ status: "canceled" }] });
    await redirectOf(startCheckout("growth", "month"));
    expect(h.stripe.checkout.sessions.create.mock.calls[0][0].subscription_data).not.toHaveProperty("trial_period_days");
  });

  it("expires other open checkouts so only one can complete", async () => {
    h.stripe.checkout.sessions.list.mockResolvedValue({ data: [{ id: "cs_old1" }, { id: "cs_old2" }] });
    await redirectOf(startCheckout("growth", "month"));
    expect(h.stripe.checkout.sessions.list).toHaveBeenCalledWith({ customer: "cus_1", status: "open", limit: 10 });
    expect(h.stripe.checkout.sessions.expire.mock.calls.map((c) => c[0])).toEqual(["cs_old1", "cs_old2"]);
  });

  it("is for admins only, with a known interval, when configured", async () => {
    expect((await startCheckout("growth", "weekly")).error).toMatch(/monthly or yearly/);
    asRole("recruiter");
    expect(await startCheckout("growth", "month")).toEqual({ error: "You don't have permission to do that." });
    asRole("owner");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    expect((await startCheckout("growth", "month")).error).toMatch(/isn't set up/);
    expect(h.stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
});

describe("openBillingPortal", () => {
  it("opens the portal for the workspace's customer", async () => {
    expect(await redirectOf(openBillingPortal())).toBe("https://billing.stripe.test/p");
    expect(h.stripe.billingPortal.sessions.create).toHaveBeenCalledWith({
      customer: "cus_1",
      return_url: "https://app.test/dashboard/settings/billing",
    });
  });

  it("needs a billing account", async () => {
    h.admin = createQueryMock();
    expect((await openBillingPortal()).error).toMatch(/no billing account/);
  });
});

describe("changePlan", () => {
  it("opens the portal on the plan-change screen for the current subscription", async () => {
    h.admin = createQueryMock({ billing_accounts: { data: { ...ACCOUNT, stripe_subscription_id: "sub_1", status: "active" } } });
    expect(await redirectOf(changePlan())).toBe("https://billing.stripe.test/p");
    expect(h.stripe.billingPortal.sessions.create.mock.calls[0][0]).toMatchObject({
      customer: "cus_1",
      flow_data: { type: "subscription_update", subscription_update: { subscription: "sub_1" } },
    });
  });

  it("needs an active subscription", async () => {
    h.admin = createQueryMock({ billing_accounts: { data: { ...ACCOUNT, stripe_subscription_id: "sub_1", status: "canceled" } } });
    expect((await changePlan()).error).toMatch(/no active subscription/);
    expect(h.stripe.billingPortal.sessions.create).not.toHaveBeenCalled();
  });
});

describe("refreshBilling", () => {
  it("re-syncs from Stripe", async () => {
    expect(await refreshBilling()).toEqual({});
    expect(h.sync).toHaveBeenCalledWith(h.stripe, "cus_1");
    expect(state.refresh).toHaveBeenCalled();
  });
});
