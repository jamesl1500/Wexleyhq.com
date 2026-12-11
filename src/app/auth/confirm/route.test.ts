import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { verifyOtp: vi.fn(), exchangeCodeForSession: vi.fn() };
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

const { GET } = await import("./route");

function get(query: string) {
  return GET(new NextRequest(`https://wexleyhq.com/auth/confirm?${query}`));
}

beforeEach(() => {
  auth.verifyOtp.mockReset().mockResolvedValue({ error: null });
  auth.exchangeCodeForSession.mockReset().mockResolvedValue({ error: null });
});

describe("GET /auth/confirm", () => {
  it("verifies a sign-up token and continues to next", async () => {
    const res = await get("token_hash=abc&type=signup&next=%2Fonboarding");
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "signup", token_hash: "abc" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/onboarding");
  });

  it("sends recovery links to /reset-password by default", async () => {
    const res = await get("token_hash=abc&type=recovery");
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/reset-password");
  });

  it("defaults other links to the dashboard", async () => {
    const res = await get("token_hash=abc&type=magiclink");
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/dashboard");
  });

  it("exchanges a PKCE code", async () => {
    const res = await get("code=xyz&next=%2Finvite%2Fabc");
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("xyz");
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/invite/abc");
  });

  it.each(["https%3A%2F%2Fevil.com", "%2F%2Fevil.com", "%2F%5Cevil.com"])(
    "never redirects off-site (next=%s)",
    async (next) => {
      const res = await get(`token_hash=abc&type=email&next=${next}`);
      expect(new URL(res.headers.get("location")!).origin).toBe("https://wexleyhq.com");
      expect(res.headers.get("location")).toBe("https://wexleyhq.com/dashboard");
    },
  );

  it("rejects an expired or invalid token", async () => {
    auth.verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    const res = await get("token_hash=abc&type=signup");
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/login?error=link_invalid");
  });

  it("rejects a failed code exchange", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: { code: "bad_code_verifier" } });
    const res = await get("code=xyz");
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/login?error=link_invalid");
  });

  it("rejects unknown OTP types without calling Supabase", async () => {
    const res = await get("token_hash=abc&type=sms");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/login?error=link_invalid");
  });

  it("rejects a bare visit", async () => {
    const res = await get("");
    expect(res.headers.get("location")).toBe("https://wexleyhq.com/login?error=link_invalid");
  });
});
