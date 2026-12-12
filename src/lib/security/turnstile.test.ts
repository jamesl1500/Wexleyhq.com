import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { requireHuman, verifyTurnstile } = await import("./turnstile");

describe("verifyTurnstile", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.TURNSTILE_SECRET_KEY;
  });

  it("lets everything through when no secret is configured", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await verifyTurnstile(null, null)).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a missing or oversized token without calling Cloudflare", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x-secret";
    expect(await verifyTurnstile(null, "203.0.113.7")).toBe(false);
    expect(await verifyTurnstile("x".repeat(3000), "203.0.113.7")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks Cloudflare and trusts only success: true", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x-secret";
    fetchMock.mockResolvedValueOnce(Response.json({ success: true }));
    expect(await verifyTurnstile("tok", "203.0.113.7")).toBe(true);
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.get("secret")).toBe("0x-secret");
    expect(body.get("response")).toBe("tok");
    expect(body.get("remoteip")).toBe("203.0.113.7");

    fetchMock.mockResolvedValueOnce(Response.json({ success: false, "error-codes": ["timeout-or-duplicate"] }));
    expect(await verifyTurnstile("tok", "unknown")).toBe(false);
    expect((fetchMock.mock.calls[1][1].body as URLSearchParams).has("remoteip")).toBe(false);
  });

  it("treats a network failure as a failed check", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x-secret";
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect(await verifyTurnstile("tok", null)).toBe(false);
  });

  it("requireHuman reads the header and answers 403", async () => {
    process.env.TURNSTILE_SECRET_KEY = "0x-secret";
    const res = await requireHuman(new Request("https://app.test", { method: "POST" }), "203.0.113.7");
    expect(res?.status).toBe(403);
    expect((await res!.json()).details).toEqual({ turnstile: true });

    fetchMock.mockResolvedValueOnce(Response.json({ success: true }));
    const ok = await requireHuman(
      new Request("https://app.test", { method: "POST", headers: { "x-turnstile-token": "tok" } }),
      "203.0.113.7",
    );
    expect(ok).toBeNull();
  });
});
