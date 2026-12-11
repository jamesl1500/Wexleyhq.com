import { describe, expect, it } from "vitest";
import { SLUG_PATTERN, slugProblem, slugify } from "./onboarding";

describe("slugify", () => {
  it.each([
    ["Harbor Labs, Inc.", "harbor-labs-inc"],
    ["  Acme  ", "acme"],
    ["Smith & Jones", "smith-and-jones"],
    ["Café Münster", "cafe-munster"],
    ["---Weird___Name!!!", "weird-name"],
    ["42 Robots", "42-robots"],
    ["日本", ""],
  ])("%j -> %j", (input, expected) => {
    expect(slugify(input)).toBe(expected);
  });

  it("caps at 63 characters without a trailing hyphen", () => {
    const slug = slugify(`${"a".repeat(62)} b`);
    expect(slug.length).toBeLessThanOrEqual(63);
    expect(slug.endsWith("-")).toBe(false);
    expect(SLUG_PATTERN.test(slug)).toBe(true);
  });

  it("produces slugs that pass validation for ordinary names", () => {
    for (const name of ["Harbor Labs", "Northwind Traders", "A1 Staffing", "O'Reilly Media"]) {
      expect(slugProblem(slugify(name))).toBeNull();
    }
  });
});

describe("slugProblem", () => {
  it("accepts valid slugs", () => {
    expect(slugProblem("acme")).toBeNull();
    expect(slugProblem("a1")).toBeNull();
    expect(slugProblem("harbor-labs-2")).toBeNull();
    expect(slugProblem("a".repeat(63))).toBeNull();
  });

  it("rejects too-short slugs", () => {
    expect(slugProblem("")).toMatch(/at least 2/);
    expect(slugProblem("a")).toMatch(/at least 2/);
  });

  it.each(["-acme", "acme-", "Acme", "ac me", "ac_me", "acmé", "a".repeat(64)])("rejects malformed %j", (slug) => {
    expect(slugProblem(slug)).toMatch(/lowercase letters/);
  });

  it.each(["admin", "api", "dashboard", "jobs", "login", "signup", "invite", "onboarding", "wexley", "www"])(
    "rejects reserved %j",
    (slug) => {
      expect(slugProblem(slug)).toMatch(/reserved/);
    },
  );
});
