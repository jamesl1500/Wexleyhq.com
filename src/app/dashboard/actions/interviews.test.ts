import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../test/mocks";
import { APP, ORG_A, OTHER, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const email = vi.hoisted(() => ({
  snapshot: null as null | { orgId: string; start: Date },
  scheduled: vi.fn(),
  cancelled: vi.fn(),
  offered: vi.fn(),
}));
vi.mock("@/lib/email/notify", () => ({
  loadInterview: async () => email.snapshot,
  notifyInterviewScheduled: email.scheduled,
  notifyInterviewCancelled: email.cancelled,
  notifySlotsOffered: email.offered,
}));
const { after } = await import("next/server");
/** Run whatever the action handed to after(). */
async function runAfter() {
  for (const [callback] of vi.mocked(after).mock.calls) await (callback as () => Promise<unknown>)();
}

const { cancelInterview, offerInterviewSlots, scheduleInterview, submitScorecard } = await import("./interviews");
const INTERVIEW = "83e3a2c6-94a5-46d7-8123-8e9fa0b1c2d3";

const valid = {
  applicationId: APP,
  title: "  Technical interview ",
  scheduledAt: "2026-12-15T15:00:00.000Z",
  durationMinutes: "60",
  interviewerIds: [USER, OTHER],
  meetingUrl: " meet.google.com/abc-defg-hij ",
};

const ratings = { skills: 4, problem_solving: 3, communication: 0, collaboration: 2 };

beforeEach(() => {
  resetState();
  email.snapshot = null;
  email.offered.mockReset();
});

describe("offerInterviewSlots", () => {
  const soon = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const offer = (slots: string[]) => ({
    applicationId: APP,
    title: "Intro call",
    slots,
    durationMinutes: "30",
    interviewerIds: [USER],
    meetingUrl: "",
    timeZone: "America/New_York",
  });

  it("creates the offer through the RPC and emails the candidate", async () => {
    state.rpc.mockResolvedValue({ data: INTERVIEW, error: null });
    const slots = [soon(48), soon(24)];
    expect(await offerInterviewSlots(offer(slots))).toEqual({ id: INTERVIEW });
    expect(state.rpc).toHaveBeenCalledWith("offer_interview_slots", {
      p_application: APP,
      p_title: "Intro call",
      p_slots: slots,
      p_duration: 30,
      p_interviewers: [USER],
      p_meeting_url: null,
      p_time_zone: "America/New_York",
    });
    await runAfter();
    expect(email.offered).toHaveBeenCalledWith(INTERVIEW, { timeZone: "America/New_York", schedulerId: USER });
  });

  it("checks the times before reaching the database", async () => {
    expect((await offerInterviewSlots(offer([]))).fieldErrors?.slots).toMatch(/at least one/);
    expect((await offerInterviewSlots(offer([soon(0.5)]))).fieldErrors?.slots).toMatch(/an hour from now/);
    const t = soon(24);
    expect((await offerInterviewSlots(offer([t, t]))).fieldErrors?.slots).toMatch(/only be offered once/);
    expect((await offerInterviewSlots(offer(Array.from({ length: 11 }, (_, i) => soon(24 + i))))).fieldErrors?.slots).toMatch(/up to 10/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("shows the database's objection on the times field", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "Offer between 1 and 10 times" } });
    expect((await offerInterviewSlots(offer([soon(24)]))).fieldErrors).toEqual({ slots: "Offer between 1 and 10 times" });
  });

  it("is staff only", async () => {
    asRole("interviewer");
    expect(await offerInterviewSlots(offer([soon(24)]))).toEqual({ error: "You don't have permission to do that." });
  });
});

describe("scheduleInterview", () => {
  it("schedules through the atomic RPC with cleaned values", async () => {
    state.rpc.mockResolvedValue({ data: INTERVIEW, error: null });
    expect(await scheduleInterview(valid)).toEqual({ id: INTERVIEW });
    expect(state.rpc).toHaveBeenCalledWith("schedule_interview", {
      p_application: APP,
      p_title: "Technical interview",
      p_scheduled_at: "2026-12-15T15:00:00.000Z",
      p_duration: 60,
      p_interviewers: [USER, OTHER],
      p_meeting_url: "https://meet.google.com/abc-defg-hij",
    });
    expect(state.refresh).toHaveBeenCalled();

    await runAfter();
    expect(email.scheduled).toHaveBeenCalledWith(INTERVIEW, { timeZone: "UTC", notifyCandidate: true, schedulerId: USER });
  });

  it("passes the scheduler's time zone and the candidate opt-out to the emails", async () => {
    state.rpc.mockResolvedValue({ data: INTERVIEW, error: null });
    await scheduleInterview({ ...valid, timeZone: "Europe/Berlin", notifyCandidate: false });
    await runAfter();
    expect(email.scheduled).toHaveBeenCalledWith(INTERVIEW, { timeZone: "Europe/Berlin", notifyCandidate: false, schedulerId: USER });

    vi.mocked(after).mockClear();
    await scheduleInterview({ ...valid, timeZone: "Not/AZone" });
    await runAfter();
    expect(email.scheduled).toHaveBeenLastCalledWith(INTERVIEW, expect.objectContaining({ timeZone: "UTC" }));
  });

  it("sends nothing when scheduling fails", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "x" } });
    await scheduleInterview(valid);
    expect(after).not.toHaveBeenCalled();
  });

  it("refuses interviewers before reaching the database", async () => {
    asRole("interviewer");
    expect(await scheduleInterview(valid)).toEqual({ error: "You don't have permission to do that." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ interviewerIds: [] }, "interviewerIds", /at least one/],
    [{ scheduledAt: "tomorrow" }, "scheduledAt", /date and time/],
    [{ meetingUrl: "javascript:alert(1)" }, "meetingUrl", /full link/],
    [{ title: "   " }, "title", /Name the interview/],
    [{ durationMinutes: "9999" }, "durationMinutes", /.+/],
  ])("validates %o", async (patch, field, message) => {
    const res = await scheduleInterview({ ...valid, ...patch });
    expect(res.fieldErrors?.[field]).toMatch(message);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("explains a panel member who isn't on the team", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "check" } });
    expect(await scheduleInterview(valid)).toEqual({ fieldErrors: { interviewerIds: "Everyone on the panel must be on your team" } });
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("maps a missing application", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "x" } });
    expect((await scheduleInterview(valid)).error).toMatch(/no longer exists/);
  });
});

describe("cancelInterview", () => {
  it("cancels through the RPC", async () => {
    expect(await cancelInterview(INTERVIEW)).toEqual({});
    expect(state.rpc).toHaveBeenCalledWith("cancel_interview", { p_interview: INTERVIEW });
    expect(state.refresh).toHaveBeenCalled();
  });

  it("emails about upcoming interviews only, from a snapshot taken before deleting", async () => {
    const snapshot = { orgId: ORG_A, start: new Date(Date.now() + 86_400_000) };
    email.snapshot = snapshot;
    await cancelInterview(INTERVIEW, "Asia/Tokyo");
    await runAfter();
    expect(email.cancelled).toHaveBeenCalledWith(snapshot, { timeZone: "Asia/Tokyo", cancellerId: USER });

    vi.mocked(after).mockClear();
    email.snapshot = { orgId: ORG_A, start: new Date(Date.now() - 86_400_000) };
    await cancelInterview(INTERVIEW);
    expect(after).not.toHaveBeenCalled();
  });

  it("refuses an interview from another workspace without cancelling it", async () => {
    email.snapshot = { orgId: "00000000-0000-4000-8000-000000000000", start: new Date(Date.now() + 86_400_000) };
    expect((await cancelInterview(INTERVIEW)).error).toMatch(/doesn't exist/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("rejects bad ids and interviewers", async () => {
    expect((await cancelInterview("nope")).error).toMatch(/doesn't exist/);
    asRole("interviewer");
    expect((await cancelInterview(INTERVIEW)).error).toMatch(/permission/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("reports an interview that's already gone", async () => {
    state.rpc.mockResolvedValue({ error: { code: "P0002", message: "x" } });
    expect((await cancelInterview(INTERVIEW)).error).toMatch(/already cancelled/);
  });
});

describe("submitScorecard", () => {
  const assigned = { data: { id: INTERVIEW, application_id: APP, interviewer_ids: [USER] }, error: null };

  it("lets an assigned interviewer submit, and logs it", async () => {
    asRole("interviewer");
    state.db = createQueryMock({ interviews: assigned });
    expect(await submitScorecard({ interviewId: INTERVIEW, ratings, recommendation: "yes", notes: "  Clear thinker. " })).toEqual({});

    const [read, upsert, event] = state.db.calls;
    expect(read.table).toBe("interviews");
    expect(read.ops).toContainEqual(["eq", ["org_id", ORG_A]]);
    expect(upsert.table).toBe("scorecards");
    const [row, options] = upsert.ops[0][1] as [Record<string, unknown>, unknown];
    expect(row).toMatchObject({ org_id: ORG_A, interview_id: INTERVIEW, author_id: USER, ratings, recommendation: "yes", notes: "Clear thinker." });
    expect(typeof row.submitted_at).toBe("string");
    expect(options).toEqual({ onConflict: "interview_id,author_id" });
    expect(event.table).toBe("application_events");
    expect(event.ops[0][1][0]).toMatchObject({ type: "scorecard.submitted", application_id: APP, actor_id: USER });
    expect(state.refresh).toHaveBeenCalled();
  });

  it("refuses someone who isn't on the interview", async () => {
    state.db = createQueryMock({ interviews: { data: { id: INTERVIEW, application_id: APP, interviewer_ids: [OTHER] }, error: null } });
    expect((await submitScorecard({ interviewId: INTERVIEW, ratings, recommendation: "no", notes: "" })).error).toMatch(/Only interviewers/);
    expect(state.db.calls).toHaveLength(1);
  });

  it("refuses an interview it can't see", async () => {
    state.db = createQueryMock({ interviews: { data: null, error: null } });
    expect((await submitScorecard({ interviewId: INTERVIEW, ratings, recommendation: "no", notes: "" })).error).toMatch(/Only interviewers/);
  });

  it.each([
    [{ recommendation: "maybe" }, "recommendation"],
    [{ ratings: { ...ratings, skills: 7 } }, "ratings.skills"],
    [{ notes: "x".repeat(5001) }, "notes"],
  ])("validates %o", async (patch, field) => {
    const res = await submitScorecard({ interviewId: INTERVIEW, ratings, recommendation: "yes", notes: "", ...patch });
    expect(res.fieldErrors?.[field]).toBeTruthy();
    expect(state.db.calls).toHaveLength(0);
  });

  it("explains when the plan doesn't include scorecards", async () => {
    asRole("interviewer");
    state.db = createQueryMock({
      interviews: assigned,
      scorecards: { error: { code: "53400", hint: "plan_feature", message: "Scorecards aren't included in your plan" } },
    });
    const res = await submitScorecard({ interviewId: INTERVIEW, ratings, recommendation: "yes", notes: "" });
    expect(res.error).toMatch(/^Scorecards aren't included in your plan\. Upgrade to Essentials/);
    expect(state.db.calls.map((c) => c.table)).not.toContain("application_events");
  });

  it("keeps the scorecard when only the audit event fails", async () => {
    state.db = createQueryMock({ interviews: assigned, application_events: { error: { code: "XX000", message: "boom" } } });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await submitScorecard({ interviewId: INTERVIEW, ratings, recommendation: "strong_yes", notes: "" })).toEqual({});
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
