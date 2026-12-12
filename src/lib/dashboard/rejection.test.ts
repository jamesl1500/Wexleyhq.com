import { describe, expect, it } from "vitest";
import {
  DEFAULT_REJECTION_MESSAGE,
  MAX_MESSAGE,
  fillMessage,
  firstNameOf,
  readRejectionMessage,
  rejectSchema,
  rejectedToast,
  rejectionCategoryLabel,
  rejectionSendAt,
} from "./rejection";

const NOW = new Date("2026-12-10T12:00:00Z");
const ID = "0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a";

describe("rejection timing", () => {
  it("holds the email for a day by default, two days, or ten minutes", () => {
    expect(rejectionSendAt("tomorrow", NOW)?.toISOString()).toBe("2026-12-11T12:00:00.000Z");
    expect(rejectionSendAt("two_days", NOW)?.toISOString()).toBe("2026-12-12T12:00:00.000Z");
    expect(rejectionSendAt("soon", NOW)?.toISOString()).toBe("2026-12-10T12:10:00.000Z");
    expect(rejectionSendAt("none", NOW)).toBeNull();
  });

  it("says in the toast when the candidate hears", () => {
    expect(rejectedToast("Ada", "tomorrow")).toBe("Rejected Ada. The email goes out tomorrow");
    expect(rejectedToast("3 candidates", "none")).toBe("Rejected 3 candidates. No email will be sent");
  });
});

describe("rejection message", () => {
  it("fills placeholders and leaves other braces alone", () => {
    expect(fillMessage("Hi {first_name}, re {job_title} at {company}. {other}", { firstName: "Ada", jobTitle: "Engineer", company: "Acme" })).toBe(
      "Hi Ada, re Engineer at Acme. {other}",
    );
    expect(fillMessage("Hi {first_name}", { firstName: null, jobTitle: "x", company: "y" })).toBe("Hi there");
  });

  it("falls back to the default when the stored message is empty or not text", () => {
    expect(readRejectionMessage(undefined)).toBe(DEFAULT_REJECTION_MESSAGE);
    expect(readRejectionMessage("   ")).toBe(DEFAULT_REJECTION_MESSAGE);
    expect(readRejectionMessage(42)).toBe(DEFAULT_REJECTION_MESSAGE);
    expect(readRejectionMessage(" Thanks ")).toBe("Thanks");
    expect(readRejectionMessage("x".repeat(MAX_MESSAGE + 50))).toHaveLength(MAX_MESSAGE);
  });

  it("uses the default's placeholders only", () => {
    expect(DEFAULT_REJECTION_MESSAGE).toContain("{job_title}");
    expect(DEFAULT_REJECTION_MESSAGE).toContain("{company}");
  });

  it("finds a first name", () => {
    expect(firstNameOf("  Ada  Lovelace ")).toBe("Ada");
    expect(firstNameOf("")).toBeNull();
    expect(firstNameOf(null)).toBeNull();
  });
});

describe("rejectSchema", () => {
  it("needs a known reason and defaults to emailing tomorrow", () => {
    expect(rejectSchema.parse({ applicationIds: [ID], category: "skills" })).toEqual({
      applicationIds: [ID],
      category: "skills",
      timing: "tomorrow",
    });
    expect(rejectSchema.safeParse({ applicationIds: [ID], category: "vibes" }).success).toBe(false);
    expect(rejectSchema.safeParse({ applicationIds: [], category: "skills" }).success).toBe(false);
  });

  it("labels each reason", () => {
    expect(rejectionCategoryLabel("position_filled")).toBe("Position filled or closed");
    expect(rejectionCategoryLabel("nope")).toBeNull();
  });
});
