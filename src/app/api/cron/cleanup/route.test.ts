import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ rpc: h.rpc, storage: { from: () => ({ remove: h.remove }) } }),
}));

const { GET } = await import("./route");

const call = (auth?: string) =>
  GET(new Request("https://app.test/api/cron/cleanup", { headers: auth ? { authorization: auth } : {} }));
const AUTH = "Bearer s3cret-s3cret-s3cret";

describe("GET /api/cron/cleanup", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret-s3cret-s3cret";
    h.rpc.mockReset();
    h.remove.mockReset().mockResolvedValue({ data: [], error: null });
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
    vi.restoreAllMocks();
  });

  it("requires the cron secret", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer nope")).status).toBe(401);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("deletes abandoned resume rows, then their files, then old rate-limit windows", async () => {
    const full = Array.from({ length: 200 }, (_, i) => `org/${i}.pdf`);
    h.rpc.mockImplementation(async (fn: string) => {
      if (fn === "purge_rate_limits") return { data: 12, error: null };
      return h.rpc.mock.calls.filter(([f]) => f === "claim_abandoned_resumes").length === 1
        ? { data: full, error: null }
        : { data: ["org/last.pdf"], error: null };
    });

    const res = await call(AUTH);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ resumesDeleted: 201, filesFailed: 0, rateLimitRowsDeleted: 12 });
    expect(h.rpc).toHaveBeenCalledWith("claim_abandoned_resumes", { p_older_than: "24 hours", p_limit: 200 });
    expect(h.remove).toHaveBeenNthCalledWith(1, full);
    expect(h.remove).toHaveBeenNthCalledWith(2, ["org/last.pdf"]);
  });

  it("reports files it couldn't remove and keeps going", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.rpc.mockImplementation(async (fn: string) =>
      fn === "purge_rate_limits" ? { data: 0, error: null } : { data: ["org/a.pdf", "org/b.pdf"], error: null },
    );
    h.remove.mockResolvedValue({ data: null, error: { message: "storage down" } });
    expect(await (await call(AUTH)).json()).toEqual({ resumesDeleted: 2, filesFailed: 2, rateLimitRowsDeleted: 0 });
  });

  it("stops cleanly when there's nothing to do", async () => {
    h.rpc.mockImplementation(async (fn: string) => (fn === "purge_rate_limits" ? { data: 0, error: null } : { data: [], error: null }));
    expect(await (await call(AUTH)).json()).toEqual({ resumesDeleted: 0, filesFailed: 0, rateLimitRowsDeleted: 0 });
    expect(h.remove).not.toHaveBeenCalled();
  });
});
