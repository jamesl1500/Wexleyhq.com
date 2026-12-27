import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  otp: vi.fn(),
  signOut: vi.fn(),
  refresh: vi.fn(),
  notifyResponse: vi.fn(),
  notifyWithdrawn: vi.fn(),
  notifyPicked: vi.fn(),
  notifyDeletion: vi.fn(),
  getApp: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc: h.rpc, auth: { signInWithOtp: h.otp, signOut: h.signOut } }),
}));
vi.mock("@/lib/auth/create-invites", () => ({ appOrigin: async () => "https://app.test" }));
vi.mock("@/lib/email/notify", () => ({
  notifyInterviewResponse: h.notifyResponse,
  notifyApplicationWithdrawn: h.notifyWithdrawn,
  notifySlotPicked: h.notifyPicked,
  notifyDeletionRequested: h.notifyDeletion,
}));
vi.mock("next/cache", () => ({ refresh: h.refresh }));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("@/lib/portal/queries", () => ({ getPortalApplication: h.getApp }));

const { after } = await import("next/server");
const { pickInterviewSlot, requestDataDeletion, respondToInterview, sendCandidateLink, setFutureRoles, updateApplication, withdrawApplication } = await import("./actions");

const IV = "83e3a2c6-94a5-46d7-8123-8e9fa0b1c2d3";
const APP = "50b0df93-6172-43a4-9ef0-5b6c7d8e9fa0";

async function runAfter() {
  for (const [cb] of vi.mocked(after).mock.calls) await (cb as () => Promise<unknown>)();
}

const QUESTIONS = [
  { id: "why", label: "Why us?", type: "long_text", required: true, ai_fillable: false },
  { id: "visa", label: "Need a visa?", type: "yes_no", required: false, ai_fillable: true },
];

function portalApp(status = "screen") {
  return { id: APP, status, job: { questions: QUESTIONS } };
}

const EDIT = {
  applicationId: APP,
  fields: {
    full_name: " Ada Lovelace ",
    phone: "",
    location: "London",
    linkedin_url: "linkedin.com/in/ada",
    github_url: "",
    portfolio_url: "",
  },
  answers: { why: " Because ", visa: "No" },
};

beforeEach(() => {
  h.rpc.mockResolvedValue({ data: null, error: null });
  h.otp.mockResolvedValue({ error: null });
  h.getApp.mockResolvedValue(portalApp());
});

describe("sendCandidateLink", () => {
  it("creates the account if needed and lands inside the portal", async () => {
    expect(await sendCandidateLink({ email: "Ada@Example.com" }, "/candidate/applications/a1")).toEqual({ sentTo: "ada@example.com" });
    expect(h.otp).toHaveBeenCalledWith({
      email: "ada@example.com",
      options: {
        shouldCreateUser: true,
        data: { account_type: "candidate" },
        emailRedirectTo: "https://app.test/auth/confirm?next=%2Fcandidate%2Fapplications%2Fa1",
      },
    });
  });

  it("never redirects outside the portal", async () => {
    await sendCandidateLink({ email: "ada@example.com" }, "/dashboard/settings");
    expect(h.otp.mock.calls[0][0].options.emailRedirectTo).toBe("https://app.test/auth/confirm?next=%2Fcandidate");
  });

  it("validates the email and surfaces rate limits", async () => {
    expect((await sendCandidateLink({ email: "nope" })).fieldErrors?.email).toBeTruthy();
    h.otp.mockResolvedValue({ error: { code: "over_email_send_rate_limit", message: "slow" } });
    expect((await sendCandidateLink({ email: "ada@example.com" })).error).toBeTruthy();
  });
});

describe("requestDataDeletion", () => {
  it("emails the admins once, however often it's sent", async () => {
    h.rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: false, error: null });
    expect(await requestDataDeletion(APP)).toEqual({});
    expect(await requestDataDeletion(APP)).toEqual({});
    expect(h.rpc).toHaveBeenCalledWith("portal_request_deletion", { p_application: APP });
    await runAfter();
    expect(h.notifyDeletion).toHaveBeenCalledExactlyOnceWith(APP);
  });

  it("explains an application that's gone", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "x" } });
    expect((await requestDataDeletion(APP)).error).toMatch(/removed by the hiring team/);
    expect((await requestDataDeletion("nope")).error).toBeTruthy();
  });
});

describe("setFutureRoles", () => {
  it("saves the choice either way", async () => {
    expect(await setFutureRoles(APP, true)).toEqual({});
    expect(await setFutureRoles(APP, false)).toEqual({});
    expect(h.rpc.mock.calls.slice(-2)).toEqual([
      ["portal_set_future_roles", { p_application: APP, p_open: true }],
      ["portal_set_future_roles", { p_application: APP, p_open: false }],
    ]);
  });

  it("explains when it isn't offered, and checks its input", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "55000", hint: "not_offered", message: "x" } });
    expect((await setFutureRoles(APP, true)).error).toMatch(/isn't available/);
    expect((await setFutureRoles("nope", true)).error).toBeTruthy();
    expect((await setFutureRoles(APP, "yes" as never)).error).toBeTruthy();
  });
});

describe("pickInterviewSlot", () => {
  const slot = "2026-12-20T15:00:00.000Z";

  it("books the time, then sends the invites", async () => {
    expect(await pickInterviewSlot({ interviewId: IV, slot })).toEqual({});
    expect(h.rpc).toHaveBeenCalledWith("portal_pick_slot", { p_interview: IV, p_slot: slot });
    await runAfter();
    expect(h.notifyPicked).toHaveBeenCalledWith(IV);
  });

  it("says when someone else just took the time, and refreshes the list", async () => {
    h.rpc.mockResolvedValue({ error: { code: "55000", message: "That time is no longer available", hint: "slot_taken" } });
    expect(await pickInterviewSlot({ interviewId: IV, slot })).toEqual({
      error: "Sorry, that time was just taken. Please choose another.",
      slotTaken: true,
    });
    expect(h.refresh).toHaveBeenCalled();
    await runAfter();
    expect(h.notifyPicked).not.toHaveBeenCalled();
  });

  it("refuses a malformed time without calling the database", async () => {
    expect((await pickInterviewSlot({ interviewId: IV, slot: "tomorrow" })).error).toBeTruthy();
    expect(h.rpc).not.toHaveBeenCalled();
  });
});

describe("respondToInterview", () => {
  it("confirms through the RPC, then notifies the team", async () => {
    expect(await respondToInterview({ interviewId: IV, response: "confirmed" })).toEqual({});
    expect(h.rpc).toHaveBeenCalledWith("portal_respond_interview", { p_interview: IV, p_response: "confirmed", p_note: null });
    expect(h.refresh).toHaveBeenCalled();
    await runAfter();
    expect(h.notifyResponse).toHaveBeenCalledWith(IV);
  });

  it("needs a note to ask for another time", async () => {
    const res = await respondToInterview({ interviewId: IV, response: "reschedule_requested", note: "  " });
    expect(res.fieldErrors?.note).toMatch(/which days/);
    expect(h.rpc).not.toHaveBeenCalled();

    await respondToInterview({ interviewId: IV, response: "reschedule_requested", note: " Thursday morning " });
    expect(h.rpc).toHaveBeenCalledWith("portal_respond_interview", {
      p_interview: IV,
      p_response: "reschedule_requested",
      p_note: "Thursday morning",
    });
  });

  it.each([
    [{ code: "P0002", message: "Interview not found" }, /couldn't find/],
    [{ code: "55000", message: "Interview already started" }, /already started/],
    [{ code: "55000", message: "Application withdrawn" }, /withdrawn/],
    [{ code: "42501", message: "Not signed in" }, /Sign in again/],
  ])("explains %o, and sends nothing", async (error, message) => {
    h.rpc.mockResolvedValue({ data: null, error });
    expect((await respondToInterview({ interviewId: IV, response: "confirmed" })).error).toMatch(message);
    expect(after).not.toHaveBeenCalled();
  });
});

describe("withdrawApplication", () => {
  it("withdraws with an optional reason, then notifies the team", async () => {
    expect(await withdrawApplication({ applicationId: APP, reason: " Took another offer " })).toEqual({});
    expect(h.rpc).toHaveBeenCalledWith("portal_withdraw", { p_application: APP, p_reason: "Took another offer" });
    await runAfter();
    expect(h.notifyWithdrawn).toHaveBeenCalledWith(APP);

    await withdrawApplication({ applicationId: APP });
    expect(h.rpc).toHaveBeenLastCalledWith("portal_withdraw", { p_application: APP, p_reason: null });
  });

  it("refuses closed applications", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { code: "55000", message: "Application already closed" } });
    expect((await withdrawApplication({ applicationId: APP })).error).toMatch(/already closed/);
  });

  it("rejects malformed ids before calling the database", async () => {
    expect((await withdrawApplication({ applicationId: "x" })).fieldErrors?.applicationId).toBeTruthy();
    expect(h.rpc).not.toHaveBeenCalled();
  });
});

describe("updateApplication", () => {
  it("saves normalized details and answers, then goes back to the application", async () => {
    await updateApplication(EDIT);
    expect(h.getApp).toHaveBeenCalledWith(APP);
    expect(h.rpc).toHaveBeenCalledWith("portal_update_application", {
      p_application: APP,
      p_full_name: "Ada Lovelace",
      p_phone: null,
      p_location: "London",
      p_links: { linkedin: "https://linkedin.com/in/ada" },
      p_answers: { why: "Because", visa: "no" },
    });
    expect(h.redirect).toHaveBeenCalledWith(`/candidate/applications/${APP}?saved=1`);
  });

  it("returns field and answer errors without saving", async () => {
    const bad = await updateApplication({ ...EDIT, fields: { ...EDIT.fields, full_name: " ", portfolio_url: "not a link" } });
    expect(Object.keys(bad.fieldErrors ?? {}).sort()).toEqual(["full_name", "portfolio_url"]);

    const missing = await updateApplication({ ...EDIT, answers: { visa: "maybe" } });
    expect(missing.answerErrors).toEqual({
      why: "This question is required.",
      visa: "That answer isn't valid for this question.",
    });
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("never sends an email change", async () => {
    await updateApplication({ ...EDIT, fields: { ...EDIT.fields, email: "someone@else.test" } });
    expect(JSON.stringify(h.rpc.mock.calls[0][1])).not.toContain("someone@else.test");
  });

  it.each([
    ["withdrawn", /withdrawn/],
    ["rejected", /already closed/],
    ["hired", /already closed/],
  ])("refuses a %s application", async (status, message) => {
    h.getApp.mockResolvedValue(portalApp(status));
    expect((await updateApplication(EDIT)).error).toMatch(message);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("handles an application that isn't theirs, or is gone", async () => {
    h.getApp.mockResolvedValue(null);
    expect((await updateApplication(EDIT)).error).toMatch(/couldn't find/);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: "22023", message: "Answer the required questions" }, /Refresh the page/],
    [{ code: "55000", message: "Application already closed" }, /already closed/],
    [{ code: "42501", message: "Not signed in" }, /Sign in again/],
  ])("explains a database refusal %o", async (error, message) => {
    h.rpc.mockResolvedValue({ data: null, error });
    expect((await updateApplication(EDIT)).error).toMatch(message);
    expect(h.redirect).not.toHaveBeenCalled();
  });
});
