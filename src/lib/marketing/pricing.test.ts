import { describe, expect, it } from "vitest";
import { PAID_PLANS, PLAN_PRICES } from "@/lib/billing/plans";
import { plans } from "./content/pricing";
import { planOffers, productLd } from "./seo";

const dollars = (text: string) => Number(text.replace(/[^0-9]/g, ""));
const plan = (id: string) => plans.find((p) => p.id === id)!;

describe("plan prices", () => {
  it.each(PAID_PLANS)("%s matches what billing charges", (id) => {
    const { amounts, price, monthly } = plan(id);
    expect(amounts).toEqual({
      month: dollars(PLAN_PRICES[id].month.amount),
      year: dollars(PLAN_PRICES[id].year.amount) * 12,
    });
    expect(price).toBe(PLAN_PRICES[id].year.amount);
    expect(monthly).toContain(PLAN_PRICES[id].month.amount);
  });
});

describe("Product structured data", () => {
  it("lists each way of paying with the period its price covers", () => {
    const offers = planOffers(plan("essentials"));
    expect(offers.map((o) => o.price)).toEqual(["60.00", "540.00"]);
    expect(offers.map((o) => (o.priceSpecification as { referenceQuantity: { unitCode: string } }).referenceQuantity.unitCode)).toEqual(["MON", "ANN"]);
  });

  it("prices the free plan at zero", () => {
    expect(planOffers(plan("starter")).map((o) => o.price)).toEqual(["0.00"]);
  });

  it("is left out for custom pricing", () => {
    expect(productLd(plan("enterprise"))).toBeNull();
  });

  it("never claims ratings or reviews", () => {
    expect(JSON.stringify(plans.map(productLd))).not.toMatch(/aggregateRating|review/i);
  });
});
