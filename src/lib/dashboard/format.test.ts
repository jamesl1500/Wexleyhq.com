import { describe, expect, it } from "vitest";
import { describeEvent } from "./events";
import { fileSize, formatDate, initials, plural, timeAgo } from "./format";

const now = new Date("2026-12-10T12:00:00Z");

describe("timeAgo", () => {
  it.each([
    ["2026-12-10T11:59:30Z", "just now"],
    ["2026-12-10T11:55:00Z", "5m ago"],
    ["2026-12-10T09:00:00Z", "3h ago"],
    ["2026-12-08T12:00:00Z", "2d ago"],
    ["2026-11-20T12:00:00Z", "Nov 20"],
    ["2025-11-20T12:00:00Z", "Nov 20, 2025"],
  ])("%s -> %s", (value, expected) => {
    expect(timeAgo(value, now)).toBe(expected);
  });

  it("returns empty for invalid dates", () => {
    expect(timeAgo("nope", now)).toBe("");
    expect(formatDate("nope", now)).toBe("");
  });
});

describe("small formatters", () => {
  it("initials", () => {
    expect(initials("Ada Lovelace")).toBe("AL");
    expect(initials("  grace  brewster murray hopper ")).toBe("GH");
    expect(initials("Cher")).toBe("C");
    expect(initials("")).toBe("?");
    expect(initials(null)).toBe("?");
  });

  it("plural", () => {
    expect(plural(1, "candidate")).toBe("1 candidate");
    expect(plural(0, "candidate")).toBe("0 candidates");
    expect(plural(1200, "person", "people")).toBe("1,200 people");
  });

  it("fileSize", () => {
    expect(fileSize(512)).toBe("512 B");
    expect(fileSize(2048)).toBe("2 KB");
    expect(fileSize(3.5 * 1024 * 1024)).toBe("3.5 MB");
  });
});

describe("describeEvent", () => {
  it("describes submissions", () => {
    expect(describeEvent("application.submitted", { source: "careers_page" })).toBe("Applied via careers_page");
    expect(describeEvent("application.submitted", {})).toBe("Applied");
  });

  it("describes stage moves", () => {
    expect(describeEvent("stage_changed", { from: "Applied", to: "Screen", to_kind: "screen" })).toBe("Moved from Applied to Screen");
    expect(describeEvent("stage_changed", { to: "Offer", to_kind: "offer" })).toBe("Moved to Offer");
    expect(describeEvent("stage_changed", { to: "Hired", to_kind: "hired" })).toBe("Marked as hired");
    expect(describeEvent("stage_changed", { to: "Rejected", to_kind: "rejected", reason: "Timing" })).toBe("Rejected: Timing");
    expect(describeEvent("stage_changed", { to: "Rejected", to_kind: "rejected" })).toBe("Rejected");
    expect(
      describeEvent("stage_changed", { to: "Rejected", to_kind: "rejected", category: "experience", reason: "Junior", email_at: "2026-12-11T12:00:00Z" }),
    ).toBe("Rejected: Not enough relevant experience. Junior · email scheduled");
  });

  it("describes self-scheduling", () => {
    expect(describeEvent("interview.slots_offered", { title: "Intro call", count: 3 })).toBe("Offered 3 times for Intro call");
    expect(describeEvent("interview.scheduled", { title: "Intro call", picked_by: "candidate" })).toBe("Candidate picked a time for Intro call");
  });

  it("describes a candidate's edits", () => {
    expect(describeEvent("application.updated", { fields: ["phone", "linkedin_url"], answers: ["why", "visa"] })).toBe(
      "Candidate updated their application: phone, LinkedIn and 2 answers",
    );
    expect(describeEvent("application.updated", { fields: [], answers: ["why"] })).toBe("Candidate updated their application: 1 answer");
    expect(describeEvent("application.updated", { fields: "nope" })).toBe("Candidate updated their application");
  });

  it("copes with odd payloads and unknown types", () => {
    expect(describeEvent("stage_changed", null)).toBe("Moved to another stage");
    expect(describeEvent("stage_changed", [] as unknown as Record<string, unknown>)).toBe("Moved to another stage");
    expect(describeEvent("offer.sent", {})).toBe("offer sent");
  });
});
