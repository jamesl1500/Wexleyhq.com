import { afterEach, describe, expect, it, vi } from "vitest";
import { describeStatus, isPlanId, planForPrice, planLimitMessage, priceIdFor } from "./plans";

afterEach(() => vi.unstubAllEnvs());

describe("plan prices", () => {
  it("reads Price IDs from the environment and ignores anything that isn't one", () => {
    vi.stubEnv("STRIPE_PRICE_GROWTH_MONTHLY", "price_month123");
    vi.stubEnv("STRIPE_PRICE_GROWTH_YEARLY", "prod_notaprice");
    vi.stubEnv("STRIPE_PRICE_ESSENTIALS_YEARLY", "price_ey");
    expect(priceIdFor("growth", "month")).toBe("price_month123");
    expect(priceIdFor("growth", "year")).toBeNull();
    expect(priceIdFor("essentials", "year")).toBe("price_ey");
  });

  it("maps each configured price to its plan", () => {
    vi.stubEnv("STRIPE_PRICE_GROWTH_MONTHLY", "price_m");
    vi.stubEnv("STRIPE_PRICE_GROWTH_YEARLY", "price_y");
    vi.stubEnv("STRIPE_PRICE_ESSENTIALS_MONTHLY", "price_em");
    vi.stubEnv("STRIPE_PRICE_ESSENTIALS_YEARLY", "price_ey");
    expect(planForPrice("price_m")).toBe("growth");
    expect(planForPrice("price_y")).toBe("growth");
    expect(planForPrice("price_em")).toBe("essentials");
    expect(planForPrice("price_ey")).toBe("essentials");
    expect(planForPrice("price_someone_else")).toBeNull();
    expect(planForPrice(null)).toBeNull();
  });
});

describe("describeStatus", () => {
  it.each([
    [null, false, "No subscription", "neutral"],
    ["trialing", false, "Free trial", "good"],
    ["trialing", true, "Trial, ends without renewing", "warn"],
    ["active", false, "Active", "good"],
    ["active", true, "Cancels at period end", "warn"],
    ["past_due", false, "Payment failed, retrying", "bad"],
    ["canceled", false, "Cancelled", "neutral"],
  ] as const)("%s (cancel=%s) → %s", (status, cancel, label, tone) => {
    expect(describeStatus(status, cancel)).toEqual({ label, tone });
  });
});

describe("planLimitMessage", () => {
  it("explains plan-limit errors and ignores everything else", () => {
    expect(planLimitMessage({ code: "53400", message: "Your plan allows 5 open jobs" }, "jobs")).toBe(
      "Your plan allows 5 open jobs. Close another job, or upgrade in Settings → Plan & billing.",
    );
    expect(planLimitMessage({ code: "53400", message: "Your plan allows 10 seats" }, "seats")).toMatch(/^Your plan allows 10 seats\. .*upgrade/);
    expect(planLimitMessage({ code: "53400", message: "<script>" }, "jobs")).toMatch(/^You've reached your plan's limit\./);
    expect(planLimitMessage({ code: "23505" }, "jobs")).toBeNull();
    expect(planLimitMessage(null, "seats")).toBeNull();
  });
});

it("isPlanId", () => {
  expect(["free", "essentials", "growth", "enterprise", "pro", null].map(isPlanId)).toEqual([true, true, true, true, false, false]);
});
