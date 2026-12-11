import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ deliver: vi.fn(), purge: vi.fn() }));
vi.mock("@/lib/email/outbox", () => ({ deliverDue: h.deliver, purgeOldEmails: h.purge }));

const { GET } = await import("./route");

const call = (auth?: string) =>
  GET(new Request("https://app.test/api/cron/email", { headers: auth ? { authorization: auth } : {} }));

describe("GET /api/cron/email", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret-s3cret-s3cret";
    h.deliver.mockResolvedValue({ sent: 0, retrying: 0, failed: 0 });
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("requires the cron secret", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    delete process.env.CRON_SECRET;
    expect((await call("Bearer ")).status).toBe(401);
    expect(h.deliver).not.toHaveBeenCalled();
  });

  it("drains the queue in batches, then clears old bodies", async () => {
    h.deliver
      .mockResolvedValueOnce({ sent: 9, retrying: 1, failed: 0 })
      .mockResolvedValueOnce({ sent: 2, retrying: 0, failed: 1 });
    const res = await call("Bearer s3cret-s3cret-s3cret");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sent: 11, retrying: 1, failed: 1 });
    expect(h.deliver).toHaveBeenCalledTimes(2);
    expect(h.deliver).toHaveBeenCalledWith({ limit: 10 });
    expect(h.purge).toHaveBeenCalledTimes(1);
  });
});
