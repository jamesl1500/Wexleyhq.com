import { beforeEach, describe, expect, it, vi } from "vitest";
import { headersMock, redirectMock, redirectOf } from "../../../test/mocks";

const auth = {
  signInWithPassword: vi.fn(),
  signInWithOtp: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getClaims: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
};
let requestHeaders = headersMock({ origin: "http://localhost:3000" });

vi.mock("next/navigation", () => ({ redirect: (url: string) => redirectMock(url) }));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

const actions = await import("./actions");

beforeEach(() => {
  requestHeaders = headersMock({ origin: "http://localhost:3000" });
  for (const fn of Object.values(auth)) fn.mockReset();
});

describe("signIn", () => {
  it("returns field errors without calling Supabase for invalid input", async () => {
    expect(await actions.signIn({ email: "nope", password: "" })).toEqual({
      fieldErrors: { email: "Enter a valid email address", password: "Enter your password" },
    });
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it("normalises the email and redirects to a safe next", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    const url = await redirectOf(actions.signIn({ email: " Ada@Example.com", password: "pw" }, { next: "/jobs/acme" }));
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: "ada@example.com", password: "pw" });
    expect(url).toBe("/jobs/acme");
  });

  it.each([null, "https://evil.com", "//evil.com", "/login"])("falls back to /dashboard for next=%j", async (next) => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await redirectOf(actions.signIn({ email: "a@b.co", password: "pw" }, { next }))).toBe("/dashboard");
  });

  it("maps bad credentials to a friendly error", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "Invalid login" } });
    const result = await actions.signIn({ email: "a@b.co", password: "pw" });
    expect(result.error).toMatch(/don't match/);
    expect(result.unconfirmedEmail).toBeUndefined();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("offers a resend when the email is unconfirmed", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
    expect(await actions.signIn({ email: "A@B.co", password: "pw" })).toEqual({
      error: expect.stringMatching(/confirm your email/),
      unconfirmedEmail: "a@b.co",
    });
  });
});

describe("sendMagicLink", () => {
  it("never creates users and links back through /auth/confirm on the request origin", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    expect(await actions.sendMagicLink({ email: "a@b.co" }, { next: "/onboarding/team" })).toEqual({ sentTo: "a@b.co" });
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "a@b.co",
      options: {
        shouldCreateUser: false,
        emailRedirectTo: "http://localhost:3000/auth/confirm?next=%2Fonboarding%2Fteam",
      },
    });
  });

  it("falls back to the site URL when there is no origin header", async () => {
    requestHeaders = headersMock();
    auth.signInWithOtp.mockResolvedValue({ error: null });
    await actions.sendMagicLink({ email: "a@b.co" });
    expect(auth.signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toBe(
      "https://wexleyhq.com/auth/confirm?next=%2Fdashboard",
    );
  });

  it("does not reveal whether an account exists", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { code: "otp_disabled", message: "Signups not allowed for otp" } });
    expect(await actions.sendMagicLink({ email: "ghost@b.co" })).toEqual({ sentTo: "ghost@b.co" });
  });

  it("does surface rate limits", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { code: "over_email_send_rate_limit" } });
    expect((await actions.sendMagicLink({ email: "a@b.co" })).error).toMatch(/Too many attempts/);
  });

  it("validates the email", async () => {
    expect(await actions.sendMagicLink({ email: "" })).toEqual({ fieldErrors: { email: "Enter a valid email address" } });
  });
});

describe("signUp", () => {
  const input = { fullName: " Ada Lovelace ", email: "Ada@Example.com", password: "correct horse" };

  it("asks the person to confirm their email when there is no session", async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: "u1" }, session: null }, error: null });
    expect(await actions.signUp(input, { plan: "growth" })).toEqual({ sentTo: "ada@example.com" });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "ada@example.com",
      password: "correct horse",
      options: {
        emailRedirectTo: "http://localhost:3000/auth/confirm?next=%2Fonboarding",
        data: { full_name: "Ada Lovelace", signup_plan: "growth" },
      },
    });
  });

  it("drops unknown plans from metadata", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await actions.signUp(input, { plan: "free-forever" });
    expect(auth.signUp.mock.calls[0][0].options.data).toEqual({ full_name: "Ada Lovelace" });
  });

  it("goes straight on when confirmation is off and a session exists", async () => {
    auth.signUp.mockResolvedValue({ data: { session: { access_token: "t" } }, error: null });
    expect(await redirectOf(actions.signUp(input))).toBe("/onboarding");
  });

  it("keeps an invite link as the destination", async () => {
    auth.signUp.mockResolvedValue({ data: { session: { access_token: "t" } }, error: null });
    expect(await redirectOf(actions.signUp(input, { next: "/invite/abc" }))).toBe("/invite/abc");
  });

  it("puts weak-password errors on the password field", async () => {
    auth.signUp.mockResolvedValue({ data: {}, error: { code: "weak_password", message: "pwned" } });
    expect(await actions.signUp(input)).toEqual({ fieldErrors: { password: expect.stringMatching(/data breach/) } });
  });

  it("returns other errors as a form error", async () => {
    auth.signUp.mockResolvedValue({ data: {}, error: { code: "signup_disabled" } });
    expect((await actions.signUp(input)).error).toMatch(/paused/);
  });

  it("rejects short passwords before calling Supabase", async () => {
    expect(await actions.signUp({ ...input, password: "short" })).toEqual({
      fieldErrors: { password: "Use at least 8 characters" },
    });
    expect(auth.signUp).not.toHaveBeenCalled();
  });
});

describe("resendConfirmation", () => {
  it("resends the signup email back to onboarding", async () => {
    auth.resend.mockResolvedValue({ error: null });
    expect(await actions.resendConfirmation({ email: "a@b.co" })).toEqual({
      sentTo: "a@b.co",
      notice: "We sent a new confirmation link.",
    });
    expect(auth.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "a@b.co",
      options: { emailRedirectTo: "http://localhost:3000/auth/confirm?next=%2Fonboarding" },
    });
  });

  it("reports failures but keeps the address", async () => {
    auth.resend.mockResolvedValue({ error: { code: "over_email_send_rate_limit" } });
    expect(await actions.resendConfirmation({ email: "a@b.co" })).toEqual({
      sentTo: "a@b.co",
      error: expect.stringMatching(/Too many/),
    });
  });

  it("rejects an invalid email", async () => {
    expect(await actions.resendConfirmation({ email: "x" })).toEqual({ error: "Enter a valid email address" });
  });
});

describe("requestPasswordReset", () => {
  it("sends a recovery link to /reset-password", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    expect(await actions.requestPasswordReset({ email: "a@b.co" })).toEqual({ sentTo: "a@b.co" });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith("a@b.co", {
      redirectTo: "http://localhost:3000/auth/confirm?next=%2Freset-password",
    });
  });

  it("answers the same for unknown accounts", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: { code: "user_not_found" } });
    expect(await actions.requestPasswordReset({ email: "ghost@b.co" })).toEqual({ sentTo: "ghost@b.co" });
  });

  it("surfaces rate limits", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: { code: "over_request_rate_limit" } });
    expect((await actions.requestPasswordReset({ email: "a@b.co" })).error).toMatch(/Too many/);
  });
});

describe("updatePassword", () => {
  const input = { password: "new password", confirm: "new password" };

  it("requires a recovery session", async () => {
    auth.getClaims.mockResolvedValue({ data: null });
    expect((await actions.updatePassword(input)).error).toMatch(/expired/);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it("updates and redirects to the dashboard", async () => {
    auth.getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } } });
    auth.updateUser.mockResolvedValue({ error: null });
    expect(await redirectOf(actions.updatePassword(input))).toBe("/dashboard");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "new password" });
  });

  it.each(["weak_password", "same_password"])("puts %s on the password field", async (code) => {
    auth.getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } } });
    auth.updateUser.mockResolvedValue({ error: { code } });
    expect(Object.keys((await actions.updatePassword(input)).fieldErrors ?? {})).toEqual(["password"]);
  });

  it("validates the confirmation before touching the session", async () => {
    expect(await actions.updatePassword({ password: "new password", confirm: "other" })).toEqual({
      fieldErrors: { confirm: "Passwords don't match" },
    });
    expect(auth.getClaims).not.toHaveBeenCalled();
  });
});

describe("signOut", () => {
  it("signs out and returns to /login", async () => {
    auth.signOut.mockResolvedValue({ error: null });
    expect(await redirectOf(actions.signOut())).toBe("/login");
    expect(auth.signOut).toHaveBeenCalled();
  });
});
