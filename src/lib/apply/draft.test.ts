// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { clearDraft, DRAFT_TTL_MS, loadDraft, saveDraft } from "./draft";

const JOB = "job-1";
const values = { fields: { full_name: "Ada", email: "" }, answers: { q_years: "5" } };

describe("application drafts", () => {
  beforeEach(() => localStorage.clear());

  it("saves and loads typed values per job", () => {
    saveDraft(JOB, values, 1000);
    expect(loadDraft(JOB, 2000)).toEqual(values);
    expect(loadDraft("other-job", 2000)).toBeNull();
  });

  it("expires after a week and removes the stale entry", () => {
    saveDraft(JOB, values, 0);
    expect(loadDraft(JOB, DRAFT_TTL_MS + 1)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("does not keep an empty draft", () => {
    saveDraft(JOB, values);
    saveDraft(JOB, { fields: { full_name: "  " }, answers: {} });
    expect(localStorage.length).toBe(0);
  });

  it("ignores corrupt or foreign data", () => {
    localStorage.setItem(`wexley:apply:${JOB}`, "{not json");
    expect(loadDraft(JOB)).toBeNull();
    localStorage.setItem(`wexley:apply:${JOB}`, JSON.stringify({ savedAt: Date.now(), fields: { full_name: 5, email: "a@b.co" } }));
    expect(loadDraft(JOB)).toEqual({ fields: { email: "a@b.co" }, answers: {} });
  });

  it("clears a draft", () => {
    saveDraft(JOB, values);
    clearDraft(JOB);
    expect(loadDraft(JOB)).toBeNull();
  });
});
