import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../test/mocks";

const h = vi.hoisted(() => ({
  db: null as unknown as ReturnType<typeof import("../../../test/mocks").createQueryMock> & { rpc: ReturnType<typeof vi.fn> },
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.db }));

const { after } = await import("next/server");
const { deliverDue, queueEmails, retryDelayMinutes } = await import("./outbox");
const { fromAddress } = await import("./resend");

const row = (over: Record<string, unknown> = {}) => ({
  id: "e1",
  template: "team_invite",
  to_email: "ada@example.com",
  from_name: "Acme via Wexley",
  reply_to: "boss@acme.co",
  subject: "Hello",
  html: "<p>Hi</p>",
  text: "Hi",
  attachments: [{ filename: "invite.ics", content: "QQ==", contentType: "text/calendar" }],
  idempotency_key: "invite:abc",
  attempts: 1,
  ...over,
});

const fetchMock = vi.fn();

function setDb(claimed: unknown[], queued: unknown[] = [{ id: "e1", send_after: new Date().toISOString() }]) {
  h.db = Object.assign(createQueryMock({ email_outbox: { data: queued } }), {
    rpc: vi.fn().mockResolvedValue({ data: claimed, error: null }),
  });
}

function updates() {
  return h.db.calls
    .filter((c) => c.table === "email_outbox")
    .map((c) => c.ops.find(([op]) => op === "update")?.[1][0] as Record<string, unknown> | undefined);
}

beforeEach(() => {
  process.env.RESEND_API_KEY = "re_test";
  delete process.env.EMAIL_FROM;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RESEND_API_KEY;
});

describe("queueEmails", () => {
  it("stores emails once per idempotency key and sends after the response", async () => {
    setDb([]);
    const ids = await queueEmails([
      { orgId: "o1", template: "t", to: " Ada@Example.com ", email: { subject: "s", html: "h", text: "t" }, idempotencyKey: "k1" },
      { orgId: "o1", template: "t", to: "not-an-email", email: { subject: "s", html: "h", text: "t" }, idempotencyKey: "k2" },
    ]);
    expect(ids).toEqual(["e1"]);
    const upsert = h.db.calls[0].ops.find(([op]) => op === "upsert")!;
    expect(upsert[1][0]).toEqual([expect.objectContaining({ to_email: "ada@example.com", idempotency_key: "k1" })]);
    expect(upsert[1][1]).toEqual({ onConflict: "idempotency_key", ignoreDuplicates: true });
    expect(after).toHaveBeenCalledTimes(1);
  });

  it("holds emails with a later send time for the scheduled job", async () => {
    const later = new Date(Date.now() + 86_400_000);
    setDb([], [{ id: "e2", send_after: later.toISOString() }]);
    vi.mocked(after).mockClear();
    const ids = await queueEmails([
      {
        orgId: "o1",
        template: "application_rejected",
        to: "ada@example.com",
        email: { subject: "s", html: "h", text: "t" },
        idempotencyKey: "k3",
        sendAfter: later,
        applicationId: "a1",
      },
    ]);
    expect(ids).toEqual(["e2"]);
    const upsert = h.db.calls[0].ops.find(([op]) => op === "upsert")!;
    expect(upsert[1][0]).toEqual([expect.objectContaining({ send_after: later.toISOString(), application_id: "a1" })]);
    expect(after).not.toHaveBeenCalled();
  });
});

describe("deliverDue", () => {
  it("sends claimed emails through Resend with the idempotency key", async () => {
    setDb([row()]);
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ id: "re_1" }), { status: 200 }));

    expect(await deliverDue({ ids: ["e1"] })).toEqual({ sent: 1, retrying: 0, failed: 0 });
    expect(h.db.rpc).toHaveBeenCalledWith("claim_email_batch", { p_limit: 25, p_ids: ["e1"] });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers["Idempotency-Key"]).toBe("invite:abc");
    expect(JSON.parse(init.body)).toMatchObject({
      from: '"Acme via Wexley" <notifications@wexleyhq.com>',
      to: ["ada@example.com"],
      reply_to: "boss@acme.co",
      attachments: [{ filename: "invite.ics", content: "QQ==", content_type: "text/calendar" }],
      tags: [{ name: "template", value: "team_invite" }],
    });
    expect(updates()).toContainEqual(expect.objectContaining({ status: "sent", provider_id: "re_1" }));
  });

  it("retries temporary failures with backoff and gives up on bad requests", async () => {
    setDb([row({ id: "a" }), row({ id: "b" }), row({ id: "c", attempts: 6 })]);
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "slow down" }), { status: 429 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: "validation_error", message: "bad to" }), { status: 422 }))
      .mockResolvedValueOnce(new Response("{}", { status: 503 }));

    expect(await deliverDue()).toEqual({ sent: 0, retrying: 1, failed: 2 });
    expect(updates().map((u) => u?.status)).toEqual(["pending", "failed", "failed"]);
  });

  it("leaves emails queued, without using an attempt, when Resend isn't configured", async () => {
    delete process.env.RESEND_API_KEY;
    setDb([row()]);
    expect(await deliverDue()).toEqual({ sent: 0, retrying: 0, failed: 0 });
    expect(h.db.rpc).not.toHaveBeenCalled();
  });

  it("backs off further with each attempt", () => {
    expect([1, 2, 3, 4, 5, 9].map(retryDelayMinutes)).toEqual([1, 5, 15, 60, 240, 240]);
  });
});

describe("fromAddress", () => {
  it("uses EMAIL_FROM and a cleaned display name", () => {
    process.env.EMAIL_FROM = "Wexley <hi@mail.example.com>";
    expect(fromAddress()).toBe("Wexley <hi@mail.example.com>");
    expect(fromAddress('Acme "Labs" <x> via Wexley')).toBe('"Acme Labs x via Wexley" <hi@mail.example.com>');
    process.env.EMAIL_FROM = "bare@mail.example.com";
    expect(fromAddress("Acme")).toBe('"Acme" <bare@mail.example.com>');
  });
});
