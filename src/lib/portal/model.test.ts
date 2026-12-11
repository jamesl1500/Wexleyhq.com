import { describe, expect, it } from "vitest";
import { formatLocal } from "@/components/portal/local-time";
import {
  buildTimeline,
  canEdit,
  canRespond,
  canWithdraw,
  portalDetail,
  portalSummary,
  progressIndex,
  splitInterviews,
  type PortalInterview,
} from "./model";
import { portalNext } from "./paths";

const interview = (over: Partial<PortalInterview>): PortalInterview => ({
  id: "iv",
  title: "Intro",
  scheduled_at: "2026-12-15T19:00:00Z",
  duration_minutes: 30,
  meeting_url: null,
  panel: [],
  candidate_response: null,
  candidate_note: null,
  candidate_responded_at: null,
  ...over,
});

describe("progress", () => {
  it("places each status on the tracker", () => {
    expect(progressIndex("applied")).toBe(0);
    expect(progressIndex("screen")).toBe(1);
    expect(progressIndex("interview")).toBe(2);
    expect(progressIndex("offer")).toBe(3);
    expect(progressIndex("hired")).toBe(4);
    expect(progressIndex("rejected")).toBe(-1);
    expect(progressIndex("withdrawn")).toBe(-1);
  });

  it("allows withdrawing only while in progress", () => {
    expect(canWithdraw("interview")).toBe(true);
    expect(canWithdraw("hired")).toBe(false);
    expect(canWithdraw("rejected")).toBe(false);
    expect(canWithdraw("withdrawn")).toBe(false);
  });

  it("allows editing on the same terms", () => {
    expect(canEdit("applied")).toBe(true);
    expect(canEdit("offer")).toBe(true);
    expect(canEdit("hired")).toBe(false);
    expect(canEdit("rejected")).toBe(false);
    expect(canEdit("withdrawn")).toBe(false);
  });
});

describe("buildTimeline", () => {
  it("collapses internal moves and hides stage names, newest first", () => {
    const timeline = buildTimeline([
      { type: "application.submitted", at: "2026-12-01T00:00:00Z", kind: null, title: null },
      { type: "stage_changed", at: "2026-12-02T00:00:00Z", kind: "screen", title: null },
      { type: "stage_changed", at: "2026-12-03T00:00:00Z", kind: "screen", title: null },
      { type: "interview.scheduled", at: "2026-12-04T00:00:00Z", kind: null, title: "Intro call" },
      { type: "stage_changed", at: "2026-12-05T00:00:00Z", kind: "interview", title: null },
      { type: "scorecard.submitted", at: "2026-12-06T00:00:00Z", kind: null, title: null },
      { type: "application.withdrawn", at: "2026-12-07T00:00:00Z", kind: null, title: null },
    ]);
    expect(timeline.map((t) => t.text)).toEqual([
      "You withdrew your application",
      "Interviewing",
      "Intro call scheduled",
      "Under review",
      "Application submitted",
    ]);
  });

  it("ignores moves within the first stage", () => {
    const timeline = buildTimeline([
      { type: "application.submitted", at: "2026-12-01T00:00:00Z", kind: null, title: null },
      { type: "stage_changed", at: "2026-12-02T00:00:00Z", kind: "applied", title: null },
    ]);
    expect(timeline).toHaveLength(1);
  });

  it("notes the candidate's own edits", () => {
    const timeline = buildTimeline([
      { type: "application.submitted", at: "2026-12-01T00:00:00Z", kind: null, title: null },
      { type: "application.updated", at: "2026-12-02T00:00:00Z", kind: null, title: null },
    ]);
    expect(timeline[0].text).toBe("You updated your application");
  });
});

describe("interviews", () => {
  const now = Date.parse("2026-12-15T19:10:00Z");

  it("treats an interview in progress as upcoming", () => {
    const { upcoming, past } = splitInterviews(
      [
        interview({ id: "later", scheduled_at: "2026-12-20T19:00:00Z" }),
        interview({ id: "now", scheduled_at: "2026-12-15T19:00:00Z" }),
        interview({ id: "done", scheduled_at: "2026-12-10T19:00:00Z" }),
      ],
      now,
    );
    expect(upcoming.map((i) => i.id)).toEqual(["now", "later"]);
    expect(past.map((i) => i.id)).toEqual(["done"]);
  });

  it("only takes responses before the start, on open applications", () => {
    expect(canRespond(interview({ scheduled_at: "2026-12-15T19:00:00Z" }), "interview", now)).toBe(false);
    expect(canRespond(interview({ scheduled_at: "2026-12-16T19:00:00Z" }), "interview", now)).toBe(true);
    expect(canRespond(interview({ scheduled_at: "2026-12-16T19:00:00Z" }), "withdrawn", now)).toBe(false);
  });
});

describe("parsing", () => {
  it("accepts what portal_applications returns", () => {
    const parsed = portalSummary.parse({
      id: "a1",
      applied_at: "2026-12-01T00:00:00Z",
      status: "screen",
      withdrawn_at: null,
      job: { title: "Engineer", slug: "engineer", location: null, remote_type: "remote", open: true },
      org: { name: "Acme", slug: "acme", accent: null },
      next_interview: null,
    });
    expect(parsed.org.accent).toBeNull();
  });

  it("tolerates odd json in the submitted details", () => {
    const parsed = portalDetail.parse({
      id: "a1",
      applied_at: "2026-12-01T00:00:00Z",
      status: "applied",
      job: { title: "E", slug: "e", open: false, questions: "not an array" },
      org: { name: "Acme", slug: "acme" },
      submitted: { full_name: "Ada", email: "ada@example.com", links: null, answers: [] },
      interviews: [],
      events: [],
    });
    expect(parsed.job.questions).toEqual([]);
    expect(parsed.submitted.links).toEqual({});
  });

  it("parses questions with the job form's schema, for the edit form", () => {
    const parsed = portalDetail.parse({
      id: "a1",
      applied_at: "2026-12-01T00:00:00Z",
      status: "applied",
      job: {
        title: "E",
        slug: "e",
        open: true,
        questions: [{ id: "visa", label: "Need a visa?", type: "yes_no" }],
      },
      org: { name: "Acme", slug: "acme" },
      submitted: { full_name: "Ada", email: "ada@example.com", links: {}, answers: {} },
      interviews: [],
      events: [],
    });
    expect(parsed.job.questions).toEqual([
      { id: "visa", label: "Need a visa?", type: "yes_no", required: false, ai_fillable: true },
    ]);
  });

  it("rejects an unknown status", () => {
    expect(portalSummary.safeParse({ status: "ghosted" }).success).toBe(false);
  });
});

describe("portalNext", () => {
  it.each([
    [undefined, "/candidate"],
    ["/candidate/applications/a1", "/candidate/applications/a1"],
    ["/candidate?x=1", "/candidate?x=1"],
    ["/candidate/sign-in", "/candidate"],
    ["/dashboard", "/candidate"],
    ["/candidates", "/candidate"],
    ["//evil.com", "/candidate"],
    ["https://evil.com/candidate", "/candidate"],
  ])("%s → %s", (input, expected) => {
    expect(portalNext(input)).toBe(expected);
  });
});

describe("formatLocal", () => {
  it("formats in the given zone", () => {
    expect(formatLocal("2026-12-15T19:00:00Z", "time", "America/New_York")).toBe("2:00 PM EST");
    expect(formatLocal("2026-12-15T19:00:00Z", "weekday-date", "UTC")).toBe("Tuesday, December 15");
  });
});
