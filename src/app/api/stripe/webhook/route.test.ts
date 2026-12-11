import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../../test/mocks";

const h = vi.hoisted(() => ({
  db: null as unknown as ReturnType<typeof import("../../../../../test/mocks").createQueryMock>,
  construct: vi.fn(),
  retrieveCharge: vi.fn(),
  sync: vi.fn(),
}));

vi.mock("@/lib/billing/stripe", () => ({
  getStripe: () => ({ webhooks: { constructEventAsync: h.construct }, charges: { retrieve: h.retrieveCharge } }),
}));
vi.mock("@/lib/billing/sync", () => ({ syncCustomer: h.sync }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.db }));

const { POST } = await import("./route");
const ORG = "0b6b8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

function post(signature: string | null = "t=1,v1=abc") {
  return POST(
    new Request("https://app.test/api/stripe/webhook", {
      method: "POST",
      body: '{"raw":true}',
      headers: signature ? { "stripe-signature": signature } : {},
    }),
  );
}

const event = (type: string, object: Record<string, unknown>) => ({ id: "evt_1", type, livemode: false, data: { object } });

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "rk_test_x");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_x");
  h.db = createQueryMock();
  h.construct.mockReset();
  h.retrieveCharge.mockReset();
  h.sync.mockReset().mockResolvedValue(ORG);
});

describe("Stripe webhook", () => {
  it("is unavailable until configured", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    expect((await post()).status).toBe(503);
  });

  it("rejects missing and invalid signatures", async () => {
    expect((await post(null)).status).toBe(400);
    h.construct.mockRejectedValue(new Error("bad sig"));
    expect((await post()).status).toBe(400);
    expect(h.sync).not.toHaveBeenCalled();
  });

  it("verifies the raw body", async () => {
    h.construct.mockResolvedValue(event("customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    await post();
    expect(h.construct).toHaveBeenCalledWith('{"raw":true}', "t=1,v1=abc", "whsec_x");
  });

  it("re-syncs the customer on subscription events and records the event once", async () => {
    h.construct.mockResolvedValue(event("customer.subscription.updated", { id: "sub_1", customer: "cus_1" }));
    const res = await post();
    expect(res.status).toBe(200);
    expect(h.sync).toHaveBeenCalledWith(expect.anything(), "cus_1", h.db);
    const record = h.db.calls.find((c) => c.table === "stripe_events")!;
    expect(record.ops[0]).toEqual([
      "upsert",
      [
        expect.objectContaining({ id: "evt_1", type: "customer.subscription.updated", org_id: ORG }),
        { onConflict: "id", ignoreDuplicates: true },
      ],
    ]);
  });

  it("finds the customer of a dispute through its charge", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    h.construct.mockResolvedValue(event("charge.dispute.created", { id: "dp_1", charge: "ch_1", amount: 12000, currency: "usd", reason: "fraudulent" }));
    h.retrieveCharge.mockResolvedValue({ customer: "cus_1" });
    h.db = createQueryMock({ billing_accounts: { data: { org_id: ORG } } });
    expect((await post()).status).toBe(200);
    expect(h.retrieveCharge).toHaveBeenCalledWith("ch_1");
    expect(h.sync).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(ORG));
  });

  it("ignores events it doesn't handle", async () => {
    h.construct.mockResolvedValue(event("customer.created", { id: "cus_1" }));
    expect(await (await post()).json()).toEqual({ received: true, ignored: true });
    expect(h.db.calls).toHaveLength(0);
  });

  it("returns 500 so Stripe retries when handling fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.construct.mockResolvedValue(event("invoice.paid", { id: "in_1", customer: "cus_1" }));
    h.sync.mockRejectedValue(new Error("db down"));
    expect((await post()).status).toBe(500);
  });
});
