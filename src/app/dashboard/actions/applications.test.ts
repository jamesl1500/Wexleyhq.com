import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../test/mocks";
import { APP, ORG_A, STAGE, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());
const notifyApplicationsRejected = vi.fn();
const sendApplicationUpdate = vi.fn();
vi.mock("@/lib/email/notify", () => ({
  notifyApplicationsRejected: (...a: unknown[]) => notifyApplicationsRejected(...a),
  sendApplicationUpdate: (...a: unknown[]) => sendApplicationUpdate(...a),
}));

const draftFeedback = vi.fn();
const overUserLimit = vi.fn();
vi.mock("@/lib/dashboard/draft-feedback", () => ({ draftFeedback: (...a: unknown[]) => draftFeedback(...a) }));
vi.mock("@/lib/security/rate-limit", () => ({ overUserLimit: (...a: unknown[]) => overUserLimit(...a) }));

const { addNote, deleteNote, draftRejectionFeedback, moveApplication, moveApplications, rejectApplications, sendCandidateUpdate } = await import("./applications");
const APP_2 = "0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a";
const DAY = 86_400_000;
const NOTE = "72d2f1b5-8394-45c6-9012-7d8e9fa0b1c2";

beforeEach(() => {
  resetState();
  notifyApplicationsRejected.mockReset();
  sendApplicationUpdate.mockReset().mockResolvedValue(true);
  draftFeedback.mockReset().mockResolvedValue({ note: "A kind note." });
  overUserLimit.mockReset().mockResolvedValue(false);
});

describe("draftRejectionFeedback", () => {
  const rated = (ratings: object, submitted_at: string | null = "2026-01-01T00:00:00Z") => {
    state.db = createQueryMock({ applications: { data: { id: APP, jobs: { title: "Engineer" }, interviews: [{ scorecards: [{ ratings, submitted_at }] }] } } });
  };
  const input = { applicationId: APP, criteria: ["skills"], detail: "  Missed cache staleness  " };

  it("sends the job title, chosen areas and typed detail, and nothing else", async () => {
    rated({ skills: 2 });
    expect(await draftRejectionFeedback(input)).toEqual({ note: "A kind note." });
    expect(draftFeedback).toHaveBeenCalledExactlyOnceWith({ jobTitle: "Engineer", criteria: ["skills"], detail: "Missed cache staleness" });
    expect(state.db.calls[0].ops).toContainEqual(["eq", ["org_id", ORG_A]]);
  });

  it("only drafts about areas a submitted scorecard rated", async () => {
    rated({ skills: 0, communication: 3 });
    expect((await draftRejectionFeedback(input)).error).toMatch(/rated/);
    rated({ skills: 2 }, null);
    expect((await draftRejectionFeedback(input)).error).toMatch(/rated/);
    expect((await draftRejectionFeedback({ ...input, criteria: [] })).error).toBeTruthy();
    expect((await draftRejectionFeedback({ ...input, criteria: ["skills", "communication", "collaboration"] })).error).toMatch(/up to 2/);
    expect(draftFeedback).not.toHaveBeenCalled();
  });

  it("stops at the limit, for interviewers, and for candidates RLS hides", async () => {
    expect((await draftRejectionFeedback(input)).error).toMatch(/no longer exists/);
    rated({ skills: 2 });
    overUserLimit.mockResolvedValue(true);
    expect((await draftRejectionFeedback(input)).error).toMatch(/a lot of drafts/);
    asRole("interviewer");
    expect((await draftRejectionFeedback(input)).error).toMatch(/permission/);
    expect(draftFeedback).not.toHaveBeenCalled();
  });

  it.each([["personal", /personal/], ["unusable", /fair feedback/], ["unavailable", /write it yourself/]])("explains %s", async (problem, message) => {
    rated({ skills: 2 });
    draftFeedback.mockResolvedValue({ problem });
    expect((await draftRejectionFeedback(input)).error).toMatch(message);
  });
});

describe("sendCandidateUpdate", () => {
  const found = (over: object = {}) => {
    state.db = createQueryMock({ applications: { data: { id: APP, withdrawn_at: null, pipeline_stages: { kind: "screen" }, ...over } } });
  };

  it("emails the candidate and logs what was said", async () => {
    found();
    expect(await sendCandidateUpdate({ applicationId: APP, message: "  Still reading.  " })).toEqual({});
    expect(sendApplicationUpdate).toHaveBeenCalledWith(APP, "Still reading.", USER);
    expect(state.db.calls[0].ops).toContainEqual(["eq", ["org_id", ORG_A]]);
    const log = state.db.calls.find((c) => c.table === "application_events")!;
    expect(log.ops[0]).toEqual(["insert", [expect.objectContaining({ actor_id: USER, type: "candidate.update_sent", payload: { message: "Still reading." } })]]);
  });

  it.each([
    ["withdrawn", { withdrawn_at: "2026-01-01T00:00:00Z" }],
    ["rejected", { pipeline_stages: { kind: "rejected" } }],
  ])("doesn't email someone who's %s", async (_, over) => {
    found(over);
    expect((await sendCandidateUpdate({ applicationId: APP, message: "Hi" })).error).toBeTruthy();
    expect(sendApplicationUpdate).not.toHaveBeenCalled();
  });

  it("doesn't email candidates RLS hides, or for interviewers, or with nothing to say", async () => {
    expect((await sendCandidateUpdate({ applicationId: APP, message: "Hi" })).error).toMatch(/no longer exists/);
    found();
    expect((await sendCandidateUpdate({ applicationId: APP, message: "   " })).fieldErrors).toHaveProperty("message");
    asRole("interviewer");
    expect((await sendCandidateUpdate({ applicationId: APP, message: "Hi" })).error).toBeTruthy();
    expect(sendApplicationUpdate).not.toHaveBeenCalled();
  });

  it("says so, and logs nothing, when the email wasn't queued", async () => {
    found();
    sendApplicationUpdate.mockResolvedValue(false);
    expect((await sendCandidateUpdate({ applicationId: APP, message: "Hi" })).error).toMatch(/couldn't send/);
    expect(state.db.calls.some((c) => c.table === "application_events")).toBe(false);
  });
});

describe("moveApplication", () => {
  it("moves through the atomic RPC and refreshes", async () => {
    expect(await moveApplication({ applicationId: APP, stageId: STAGE, reason: "  Timing  " })).toEqual({});
    expect(state.rpc).toHaveBeenCalledWith("move_application", expect.objectContaining({ p_application: APP, p_stage: STAGE, p_reason: "Timing" }));
    expect(state.refresh).toHaveBeenCalled();
    expect(notifyApplicationsRejected).not.toHaveBeenCalled();
  });

  it("passes the rejection reason and email time, and queues the email", async () => {
    state.rpc.mockResolvedValue({ data: { to_kind: "rejected", changed: true }, error: null });
    const before = Date.now();
    expect(await moveApplication({ applicationId: APP, stageId: STAGE, category: "experience", timing: "two_days" })).toEqual({});
    const args = state.rpc.mock.calls[0][1];
    expect(args).toMatchObject({ p_category: "experience", p_email: true });
    const at = new Date(args.p_visible_at).getTime();
    expect(at).toBeGreaterThanOrEqual(before + 2 * DAY);
    expect(at).toBeLessThan(before + 2 * DAY + 60_000);
    expect(notifyApplicationsRejected).toHaveBeenCalledWith([APP]);
  });

  it("passes approved feedback on, and marks AI drafts", async () => {
    await moveApplication({ applicationId: APP, stageId: STAGE, category: "skills", feedback: " Nice work ", feedbackAi: true });
    expect(state.rpc.mock.calls[0][1]).toMatchObject({ p_feedback: "Nice work", p_feedback_ai: true });
    await moveApplication({ applicationId: APP, stageId: STAGE, category: "skills", feedback: "  ", feedbackAi: true });
    expect(state.rpc.mock.calls[1][1]).toMatchObject({ p_feedback: null, p_feedback_ai: false });
    expect((await moveApplication({ applicationId: APP, stageId: STAGE, feedback: "x".repeat(1201) })).error).toBeTruthy();
  });

  it("rejects without an email when asked", async () => {
    state.rpc.mockResolvedValue({ data: { to_kind: "rejected", changed: true }, error: null });
    await moveApplication({ applicationId: APP, stageId: STAGE, category: "other", timing: "none" });
    expect(state.rpc.mock.calls[0][1]).toMatchObject({ p_visible_at: null, p_email: false });
  });

  it("doesn't email again when nothing changed", async () => {
    state.rpc.mockResolvedValue({ data: { to_kind: "rejected", changed: false }, error: null });
    await moveApplication({ applicationId: APP, stageId: STAGE, category: "other" });
    expect(notifyApplicationsRejected).not.toHaveBeenCalled();
  });

  it("refuses an unknown rejection reason", async () => {
    expect(await moveApplication({ applicationId: APP, stageId: STAGE, category: "vibes" })).toEqual({ error: "That isn't a valid move." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("allows hiring managers", async () => {
    asRole("hiring_manager");
    expect(await moveApplication({ applicationId: APP, stageId: STAGE })).toEqual({});
  });

  it("refuses interviewers before reaching the database", async () => {
    asRole("interviewer");
    expect(await moveApplication({ applicationId: APP, stageId: STAGE })).toEqual({ error: "You don't have permission to do that." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("rejects malformed ids", async () => {
    expect(await moveApplication({ applicationId: "x", stageId: STAGE })).toEqual({ error: "That isn't a valid move." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["P0002", /no longer exists/],
    ["42501", /permission/],
  ])("maps %s", async (code, message) => {
    state.rpc.mockResolvedValue({ error: { code, message: "x" } });
    expect((await moveApplication({ applicationId: APP, stageId: STAGE })).error).toMatch(message);
    expect(state.refresh).not.toHaveBeenCalled();
  });
});

describe("moveApplications", () => {
  it("moves by stage kind across jobs and reports who moved", async () => {
    state.rpc.mockResolvedValue({ data: [APP], error: null });
    expect(await moveApplications({ applicationIds: [APP, APP_2], kind: "interview" })).toEqual({ moved: [APP] });
    expect(state.rpc).toHaveBeenCalledWith("bulk_move_applications", { p_applications: [APP, APP_2], p_stage: null, p_kind: "interview" });
  });

  it("moves to an exact stage", async () => {
    state.rpc.mockResolvedValue({ data: [APP], error: null });
    await moveApplications({ applicationIds: [APP], stageId: STAGE });
    expect(state.rpc).toHaveBeenCalledWith("bulk_move_applications", { p_applications: [APP], p_stage: STAGE, p_kind: null });
  });

  it("won't reject in bulk without a reason, or take both targets", async () => {
    expect((await moveApplications({ applicationIds: [APP], kind: "rejected" })).error).toBeTruthy();
    expect((await moveApplications({ applicationIds: [APP], kind: "screen", stageId: STAGE })).error).toBeTruthy();
    expect((await moveApplications({ applicationIds: [], kind: "screen" })).error).toBeTruthy();
    expect(state.rpc).not.toHaveBeenCalled();
  });
});

describe("rejectApplications", () => {
  it("rejects in one call, dedupes, and emails the ones that changed", async () => {
    state.rpc.mockResolvedValue({ data: [APP], error: null });
    const res = await rejectApplications({ applicationIds: [APP, APP_2, APP], category: "position_filled", reason: " Role closed " });
    expect(res).toEqual({ rejected: 1 });
    expect(state.rpc).toHaveBeenCalledWith(
      "reject_applications",
      expect.objectContaining({ p_applications: [APP, APP_2], p_category: "position_filled", p_reason: "Role closed", p_email: true }),
    );
    expect(notifyApplicationsRejected).toHaveBeenCalledWith([APP]);
    expect(state.refresh).toHaveBeenCalled();
  });

  it("needs a reason", async () => {
    const res = await rejectApplications({ applicationIds: [APP] });
    expect(res.fieldErrors?.category).toBeDefined();
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("caps a batch at 200", async () => {
    const ids = Array.from({ length: 201 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    expect((await rejectApplications({ applicationIds: ids, category: "other" })).fieldErrors?.applicationIds).toBeDefined();
  });

  it("is staff only", async () => {
    asRole("interviewer");
    expect(await rejectApplications({ applicationIds: [APP], category: "other" })).toEqual({ error: "You don't have permission to do that." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("reports a database failure without emailing", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "boom" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await rejectApplications({ applicationIds: [APP], category: "other" })).error).toMatch(/couldn't reject/);
    expect(notifyApplicationsRejected).not.toHaveBeenCalled();
  });
});

describe("notes", () => {
  it("writes the note as the current user in the active workspace", async () => {
    expect(await addNote({ applicationId: APP, body: "  Strong systems design.  " })).toEqual({});
    expect(state.db.calls[0]).toEqual({
      table: "notes",
      ops: [["insert", [{ org_id: ORG_A, application_id: APP, author_id: USER, body: "Strong systems design." }]]],
    });
  });

  it("lets interviewers try (RLS decides), and reports a refusal", async () => {
    asRole("interviewer");
    state.db = createQueryMock({ notes: { error: { code: "42501", message: "row-level security" } } });
    expect(await addNote({ applicationId: APP, body: "Hi" })).toEqual({ error: "You can't add notes to this application." });
  });

  it("validates the body", async () => {
    expect(await addNote({ applicationId: APP, body: " " })).toEqual({ fieldErrors: { body: "Write a note first" } });
  });

  it("deletes only within the workspace and reports notes it couldn't delete", async () => {
    state.db = createQueryMock({ notes: { data: [] } });
    expect(await deleteNote(NOTE)).toEqual({ error: "You can only delete your own notes." });
    expect(state.db.calls[0].ops).toEqual([
      ["delete", []],
      ["eq", ["org_id", ORG_A]],
      ["eq", ["id", NOTE]],
      ["select", ["id"]],
    ]);

    state.db = createQueryMock({ notes: { data: [{ id: NOTE }] } });
    expect(await deleteNote(NOTE)).toEqual({});
  });
});
