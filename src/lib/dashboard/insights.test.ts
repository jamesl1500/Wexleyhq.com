import { describe, expect, it, vi } from "vitest";
import { describeEvent } from "./events";
import { averageRating } from "./schemas";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { readInsights } = await import("./queries");

describe("readInsights", () => {
  it("reads the RPC's jsonb", () => {
    expect(
      readInsights({
        daily: [{ day: "2026-12-09", count: 3 }, { day: "2026-12-10", count: "2" }],
        funnel: { applied: 4, hired: 1 },
        stale: 2,
        sources: { careers_page: 5, linkedin: 1 },
      }),
    ).toEqual({
      daily: [
        { day: "2026-12-09", count: 3 },
        { day: "2026-12-10", count: 2 },
      ],
      funnel: { applied: 4, hired: 1 },
      stale: 2,
      sources: { careers_page: 5, linkedin: 1 },
    });
  });

  it.each([null, undefined, "x", [], 42])("survives %o", (raw) => {
    expect(readInsights(raw)).toEqual({ daily: [], funnel: {}, stale: 0, sources: {} });
  });

  it("drops malformed entries", () => {
    const out = readInsights({ daily: [null, { count: 1 }, { day: "2026-12-10" }], funnel: { applied: "x", screen: 2 }, stale: "nope" });
    expect(out.daily).toEqual([{ day: "2026-12-10", count: 0 }]);
    expect(out.funnel).toEqual({ screen: 2 });
    expect(out.stale).toBe(0);
  });
});

describe("averageRating", () => {
  it("averages rated criteria only", () => {
    expect(averageRating({ a: 4, b: 3, c: 0 })).toBe(3.5);
    expect(averageRating({ a: 1, b: 2, c: 2 })).toBe(1.7);
  });

  it.each([null, {}, { a: 0 }, { a: "4" }, { a: 9 }])("is null for %o", (v) => {
    expect(averageRating(v)).toBeNull();
  });
});

describe("describeEvent for interviews", () => {
  it.each([
    ["interview.scheduled", { title: "Onsite" }, "Scheduled Onsite"],
    ["interview.scheduled", {}, "Scheduled an interview"],
    ["interview.cancelled", { title: "Onsite" }, "Cancelled Onsite"],
    ["scorecard.submitted", { recommendation: "strong_yes" }, "Submitted a scorecard: strong yes"],
    ["scorecard.submitted", { recommendation: "<script>" }, "Submitted a scorecard"],
  ])("%s %o", (type, payload, text) => {
    expect(describeEvent(type, payload)).toBe(text);
  });
});
