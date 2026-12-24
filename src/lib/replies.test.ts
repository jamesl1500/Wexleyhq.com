import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { promiseCopy } from "./portal/model";
import { readResponseRecord, replyDate, replyDue } from "./replies";

vi.mock("server-only", () => ({}));

const due = "2026-01-09T23:59:59Z";
const clock = { due_at: due, first_reply_at: null };
const waiting = { kind: "applied", withdrawn: false } as const;
const at = (iso: string) => new Date(iso);

describe("replyDue", () => {
  it.each([
    ["2026-01-05T12:00:00Z", "later", "Reply due in 4d"],
    ["2026-01-08T12:00:00Z", "soon", "Reply due tomorrow"],
    ["2026-01-09T12:00:00Z", "soon", "Reply due today"],
    ["2026-01-10T00:00:00Z", "overdue", "Reply 1d overdue"],
    ["2026-01-12T12:00:00Z", "overdue", "Reply 3d overdue"],
  ])("at %s is %s", (now, tone, label) => {
    expect(replyDue(clock, waiting, at(now))).toEqual({ dueAt: due, tone, label });
  });

  it("is nothing once they've heard, left, been decided on, or were never promised one", () => {
    const now = at("2026-01-12T12:00:00Z");
    expect(replyDue({ ...clock, first_reply_at: "2026-01-03T00:00:00Z" }, waiting, now)).toBeNull();
    expect(replyDue(clock, { ...waiting, withdrawn: true }, now)).toBeNull();
    expect(replyDue(clock, { kind: "rejected", withdrawn: false }, now)).toBeNull();
    expect(replyDue({ due_at: null, first_reply_at: null }, waiting, now)).toBeNull();
    expect(replyDue(null, waiting, now)).toBeNull();
  });
});

it("shows the same date everywhere", () => expect(replyDate(due)).toBe("January 9"));

describe("readResponseRecord", () => {
  it("rounds against the company", () => {
    expect(readResponseRecord({ applicants: 300, replied: 299, median_days: 3.2 }).headline).toEqual({
      percent: 99,
      usually: "usually within 4 days",
    });
  });

  it("says a day, not 0 or 1 days", () => {
    expect(readResponseRecord({ applicants: 10, replied: 10, median_days: 0.1 }).headline).toEqual({ percent: 100, usually: "usually within a day" });
  });

  it("has no typical time when nobody was answered", () => {
    expect(readResponseRecord({ applicants: 12, replied: 0, median_days: null }).headline).toEqual({ percent: 0, usually: null });
  });

  it("waits for enough applicants", () => {
    expect(readResponseRecord({ applicants: 9, replied: 9, median_days: 1 })).toEqual({ applicants: 9, replied: 9, headline: null });
    expect(readResponseRecord(undefined).headline).toBeNull();
  });
});

describe("promiseCopy", () => {
  const promise = { due_at: due, first_reply_at: null };
  it("tells the candidate the date, then admits it was missed", () => {
    expect(promiseCopy(promise, "applied", "Acme", Date.parse("2026-01-05T00:00:00Z"))).toEqual({ text: "You'll hear back by January 9", late: false });
    expect(promiseCopy(promise, "screen", "Acme", Date.parse("2026-01-10T00:00:00Z"))).toMatchObject({ late: true });
  });
  it("goes away after a reply or once it's closed", () => {
    expect(promiseCopy({ ...promise, first_reply_at: due }, "applied", "Acme")).toBeNull();
    expect(promiseCopy(promise, "rejected", "Acme")).toBeNull();
    expect(promiseCopy(undefined, "applied", "Acme")).toBeNull();
  });
});

it("counts the same emails in the app and the database", async () => {
  const { REPLY_TEMPLATES } = await import("./email/notify");
  const sql = readFileSync("supabase/migrations/20261228000100_reply_promise.sql", "utf8");
  const listed = /new\.template in \(([^)]+)\)/.exec(sql)![1].match(/\w+/g);
  expect(listed).toEqual([...REPLY_TEMPLATES]);
});
