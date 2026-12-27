import { beforeEach, describe, expect, it, vi } from "vitest";
import { ratedCriteria } from "./feedback";
import { ratingsText, readSecondLook, votesText } from "./second-look";

const h = vi.hoisted(() => ({ parse: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  return { default: class { static APIError = APIError; beta = { messages: { parse: h.parse } }; } };
});
const { draftFeedback } = await import("./draft-feedback");

describe("ratedCriteria", () => {
  it("averages submitted ratings and skips what nobody rated", () => {
    expect(
      ratedCriteria([
        { ratings: { skills: 2, communication: 0 }, submitted_at: "x" },
        { ratings: { skills: 3 }, submitted_at: "x" },
        { ratings: { collaboration: 1 }, submitted_at: null },
        { ratings: null, submitted_at: "x" },
      ]),
    ).toEqual([{ key: "skills", label: "Role skills", average: 2.5 }]);
  });
});

describe("draftFeedback", () => {
  const input = { jobTitle: "Engineer", criteria: ["skills" as const], detail: "Missed cache staleness" };
  const reply = (parsed_output: unknown, stop_reason = "end_turn") => h.parse.mockResolvedValue({ parsed_output, stop_reason });
  beforeEach(() => {
    h.parse.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("returns the note", async () => {
    reply({ note: " Good work. ", problem: null });
    expect(await draftFeedback(input)).toEqual({ note: "Good work." });
    const sent = h.parse.mock.calls[0][0].messages[0].content;
    expect(sent).toContain("Role skills");
    expect(sent).toContain("Missed cache staleness");
    expect(sent).not.toContain("Collaboration");
  });

  it("passes on a problem, even with a note", async () => {
    reply({ note: "x", problem: "personal" });
    expect(await draftFeedback(input)).toEqual({ problem: "personal" });
  });

  it("fails softly on refusals, empty or oversized notes, and errors", async () => {
    reply(null, "refusal");
    expect(await draftFeedback(input)).toEqual({ problem: "unavailable" });
    reply({ note: null, problem: null });
    expect(await draftFeedback(input)).toEqual({ problem: "unavailable" });
    reply({ note: "x".repeat(1201), problem: null });
    expect(await draftFeedback(input)).toEqual({ problem: "unavailable" });
    h.parse.mockRejectedValue(new Error("secret detail"));
    expect(await draftFeedback(input)).toEqual({ problem: "unavailable" });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret detail");
  });
});

describe("second look", () => {
  const card = (recommendation: string | null) => ({ id: "c", interview: "Tech", author: null, recommendation, ratings: { skills: 3, communication: 0 }, notes: " " });
  const row = { candidate_id: "a", full_name: "Ada", application_id: "b", job_title: "Eng", same_department: true, ended_at: "2026-01-01", withdrew: false, rejection_category: null, invited_at: null };

  it("reads rows and drops a bad shape instead of breaking the board", () => {
    const [p] = readSecondLook([{ ...row, scorecards: [card("yes")] }]);
    expect(p.scorecards[0]).toMatchObject({ author: "Former teammate", notes: null });
    expect(ratingsText(p.scorecards[0].ratings)).toBe("Role skills 3");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(readSecondLook([{ nope: 1 }])).toEqual([]);
    expect(readSecondLook(null)).toEqual([]);
  });

  it("counts votes from scorecards with a recommendation", () => {
    const [p] = readSecondLook([{ ...row, scorecards: [card("yes"), card("no"), card(null)] }]);
    expect(votesText(p.scorecards)).toBe("1 of 2 scorecards said yes");
  });
});
