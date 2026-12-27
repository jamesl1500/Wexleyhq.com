import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rpc: vi.fn(), throws: false }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    if (h.throws) throw new Error("not configured");
    return { rpc: h.rpc };
  },
}));

const { clientIp, ipKey, overUserLimit, rateLimit, LIMITS } = await import("./rate-limit");

const req = (headers: Record<string, string> = {}) => new Request("https://app.test/api/leads", { method: "POST", headers });

describe("clientIp", () => {
  it("takes the first forwarded address, then x-real-ip", () => {
    expect(clientIp(req({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIp(req({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(req())).toBe("unknown");
  });
});

describe("ipKey", () => {
  it("is a stable keyed hash that never contains the address", () => {
    process.env.SUPABASE_SECRET_KEY = "secret-a";
    const a = ipKey("203.0.113.7");
    expect(a).toBe(ipKey("203.0.113.7"));
    expect(a).not.toContain("203");
    expect(ipKey("203.0.113.8")).not.toBe(a);
    process.env.SUPABASE_SECRET_KEY = "secret-b";
    expect(ipKey("203.0.113.7")).not.toBe(a);
  });
});

describe("rateLimit", () => {
  beforeEach(() => {
    h.throws = false;
    h.rpc.mockReset();
  });
  afterEach(() => vi.restoreAllMocks());

  it("counts signed-in people by id", async () => {
    h.rpc.mockResolvedValue({ data: 0, error: null });
    expect(await overUserLimit("u1", "feedback-draft")).toBe(false);
    expect(h.rpc.mock.calls[0][1]).toMatchObject({ p_bucket: "feedback-draft", p_key: "user:u1:600" });
    h.rpc.mockResolvedValue({ data: 30, error: null });
    expect(await overUserLimit("u1", "feedback-draft")).toBe(true);
  });

  it("counts every window for the bucket and lets the request through", async () => {
    h.rpc.mockResolvedValue({ data: 0, error: null });
    expect(await rateLimit(req({ "x-forwarded-for": "203.0.113.7" }), "leads")).toBeNull();
    expect(h.rpc).toHaveBeenCalledTimes(LIMITS.leads.length);
    const [fn, args] = h.rpc.mock.calls[0];
    expect(fn).toBe("rate_limit_hit");
    expect(args).toMatchObject({ p_bucket: "leads", p_limit: 5, p_window_seconds: 600 });
    expect(args.p_key).not.toContain("203.0.113.7");
  });

  // Just after midnight UTC, a 10-minute and a daily window start together.
  it("never lets two windows share a counter", async () => {
    h.rpc.mockResolvedValue({ data: 0, error: null });
    for (const bucket of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
      h.rpc.mockClear();
      await rateLimit(req({ "x-forwarded-for": "203.0.113.7" }), bucket);
      const keys = h.rpc.mock.calls.map(([, args]) => args.p_key);
      expect(new Set(keys).size).toBe(LIMITS[bucket].length);
    }
  });

  it("answers 429 with the longest Retry-After when a window is full", async () => {
    h.rpc.mockResolvedValueOnce({ data: 0, error: null }).mockResolvedValueOnce({ data: 5400, error: null });
    const res = await rateLimit(req(), "apply-upload");
    expect(res?.status).toBe(429);
    expect(res?.headers.get("Retry-After")).toBe("5400");
    expect((await res!.json()).error).toMatch(/try again in 90 minutes/);

    h.rpc.mockResolvedValueOnce({ data: 30, error: null }).mockResolvedValueOnce({ data: 0, error: null });
    expect((await (await rateLimit(req(), "apply-upload"))!.json()).error).toMatch(/wait a minute/);
    h.rpc.mockResolvedValueOnce({ data: 0, error: null }).mockResolvedValueOnce({ data: 36_000, error: null });
    expect((await (await rateLimit(req(), "apply-upload"))!.json()).error).toMatch(/about 10 hours/);
  });

  it("lets requests through when the database can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.rpc.mockResolvedValue({ data: null, error: { code: "08006", message: "down" } });
    expect(await rateLimit(req(), "apply-submit")).toBeNull();
    h.throws = true;
    expect(await rateLimit(req(), "apply-submit")).toBeNull();
  });
});
