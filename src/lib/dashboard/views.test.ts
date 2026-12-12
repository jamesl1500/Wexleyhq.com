import { describe, expect, it } from "vitest";
import { readViewFilters, sameFilters, saveViewSchema, viewHref } from "./views";

const JOB = "0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a";

describe("saved views", () => {
  it("keeps only filters the list understands", () => {
    expect(readViewFilters({ q: " ada ", stage: "screen", job: JOB, extra: 1 })).toEqual({ q: "ada", stage: "screen", job: JOB });
    expect(readViewFilters({ q: 42, stage: "ghosted", job: "nope" })).toEqual({});
    expect(readViewFilters(null)).toEqual({});
    expect(readViewFilters(["q"])).toEqual({});
  });

  it("builds the list URL", () => {
    expect(viewHref({})).toBe("/dashboard/candidates");
    expect(viewHref({ q: "ada lovelace", stage: "offer", job: JOB })).toBe(`/dashboard/candidates?q=ada+lovelace&stage=offer&job=${JOB}`);
  });

  it("compares filters, treating missing and empty alike", () => {
    expect(sameFilters({ stage: "screen" }, { stage: "screen", q: undefined })).toBe(true);
    expect(sameFilters({ stage: "screen" }, { stage: "offer" })).toBe(false);
  });

  it("needs a name of up to 60 characters", () => {
    expect(saveViewSchema.safeParse({ name: "  ", filters: {} }).success).toBe(false);
    expect(saveViewSchema.safeParse({ name: "x".repeat(61), filters: {} }).success).toBe(false);
    expect(saveViewSchema.parse({ name: " Screens ", filters: { stage: "screen" } })).toEqual({ name: "Screens", shared: false, filters: { stage: "screen" } });
  });
});
