import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../test/mocks";

const h = vi.hoisted(() => ({
  db: null as unknown,
  stripe: {
    checkout: { sessions: { list: vi.fn(), expire: vi.fn() } },
    subscriptions: { list: vi.fn(), cancel: vi.fn() },
  },
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.db }));
vi.mock("./stripe", () => ({ getStripe: () => h.stripe }));

const { cancelWorkspaceBilling } = await import("./cancel");

beforeEach(() => {
  h.db = createQueryMock({ billing_accounts: { data: { stripe_customer_id: "cus_1" } } });
  h.stripe.checkout.sessions.list.mockReset().mockResolvedValue({ data: [{ id: "cs_1" }] });
  h.stripe.checkout.sessions.expire.mockReset().mockResolvedValue({});
  h.stripe.subscriptions.list.mockReset().mockResolvedValue({
    data: [
      { id: "sub_live", status: "active" },
      { id: "sub_late", status: "past_due" },
      { id: "sub_old", status: "canceled" },
      { id: "sub_never", status: "incomplete_expired" },
    ],
  });
  h.stripe.subscriptions.cancel.mockReset().mockResolvedValue({});
});

describe("cancelWorkspaceBilling", () => {
  it("closes open checkouts and cancels every live subscription", async () => {
    await cancelWorkspaceBilling("org1");
    expect(h.stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_1");
    expect(h.stripe.subscriptions.cancel.mock.calls).toEqual([["sub_live"], ["sub_late"]]);
  });

  it("doesn't need Stripe for a workspace that never paid", async () => {
    h.db = createQueryMock({ billing_accounts: { data: null } });
    await cancelWorkspaceBilling("org1");
    expect(h.stripe.subscriptions.list).not.toHaveBeenCalled();
  });

  it("throws when Stripe or the database fails", async () => {
    h.stripe.subscriptions.cancel.mockRejectedValue(new Error("no permission"));
    await expect(cancelWorkspaceBilling("org1")).rejects.toThrow("no permission");
    h.db = createQueryMock({ billing_accounts: { error: new Error("db down") } });
    await expect(cancelWorkspaceBilling("org1")).rejects.toThrow("db down");
  });
});
