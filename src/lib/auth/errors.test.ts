import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./errors";

describe("authErrorMessage", () => {
  it.each([
    ["invalid_credentials", /don't match/],
    ["email_not_confirmed", /confirm your email/],
    ["user_already_exists", /already exists/],
    ["email_exists", /already exists/],
    ["same_password", /different from your current/],
    ["over_email_send_rate_limit", /Too many attempts/],
    ["over_request_rate_limit", /Too many attempts/],
    ["otp_expired", /expired/],
    ["signup_disabled", /paused/],
    ["session_not_found", /session has expired/],
    ["refresh_token_not_found", /session has expired/],
  ])("maps %s", (code, expected) => {
    expect(authErrorMessage({ code })).toMatch(expected);
  });

  it("distinguishes breached passwords from short ones", () => {
    expect(authErrorMessage({ code: "weak_password", message: "Password is known to be weak and easy to guess (pwned)" })).toMatch(
      /data breach/,
    );
    expect(authErrorMessage({ code: "weak_password", message: "Password found in LEAKED list" })).toMatch(/data breach/);
    expect(authErrorMessage({ code: "weak_password", message: "Password should be at least 8 characters" })).toMatch(
      /stronger password/,
    );
    expect(authErrorMessage({ code: "weak_password" })).toMatch(/stronger password/);
  });

  it("falls back for unknown, missing or null errors", () => {
    expect(authErrorMessage({ code: "something_new" })).toBe("Something went wrong. Please try again.");
    expect(authErrorMessage(null)).toBe("Something went wrong. Please try again.");
    expect(authErrorMessage(undefined, "Custom")).toBe("Custom");
  });

  it("never leaks the raw Supabase message", () => {
    expect(authErrorMessage({ code: "unexpected_failure", message: "db connection refused at 10.0.0.1" })).not.toMatch(
      /10\.0\.0\.1/,
    );
  });
});
