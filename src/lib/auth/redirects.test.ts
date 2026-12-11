import { describe, expect, it } from "vitest";
import { safeNext } from "./redirects";

describe("safeNext", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/jobs/acme/engineer?ref=1#top", "/jobs/acme/engineer?ref=1#top"],
    ["/invite/abc123", "/invite/abc123"],
    ["/onboarding/team", "/onboarding/team"],
  ])("keeps same-site path %s", (input, expected) => {
    expect(safeNext(input)).toBe(expected);
  });

  it.each([
    ["absolute URL", "https://evil.com"],
    ["protocol-relative URL", "//evil.com"],
    ["backslash trick", "/\\evil.com"],
    ["javascript: URL", "javascript:alert(1)"],
    ["relative path without slash", "dashboard"],
    ["empty string", ""],
    ["over 512 characters", `/${"a".repeat(512)}`],
    ["tab after the slash", "/\t/evil.com"],
    ["newline after the slash", "/\n/evil.com"],
    ["carriage return", "/\r\n/evil.com"],
    ["backslash after a tab", "/\t\\evil.com"],
    ["DEL character", "/\u007f/evil.com"],
  ])("rejects %s", (_label, input) => {
    expect(safeNext(input)).toBe("/dashboard");
  });

  it.each(["/login", "/login?next=/x", "/signup", "/signup/whatever", "/auth/confirm?code=1", "/./login", "/x/../signup"])(
    "never sends people back into auth page %s",
    (input) => {
      expect(safeNext(input)).toBe("/dashboard");
    },
  );

  it("does not treat lookalike paths as auth pages", () => {
    expect(safeNext("/logins-report")).toBe("/dashboard"); // starts with /login: conservatively rejected
    expect(safeNext("/blog/login-tips")).toBe("/blog/login-tips");
    expect(safeNext("/authors")).toBe("/authors");
  });

  it.each([null, undefined, 42, {}, ["/dashboard"]])("falls back for non-string %j", (input) => {
    expect(safeNext(input)).toBe("/dashboard");
  });

  it("uses the provided fallback", () => {
    expect(safeNext(null, "/onboarding")).toBe("/onboarding");
    expect(safeNext("//evil.com", "/reset-password")).toBe("/reset-password");
  });

  it("accepts exactly 512 characters", () => {
    const path = `/${"a".repeat(511)}`;
    expect(safeNext(path)).toBe(path);
  });
});
