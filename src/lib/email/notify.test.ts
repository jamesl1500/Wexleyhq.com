import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../test/mocks";
import type { EmailToQueue } from "./outbox";

const h = vi.hoisted(() => ({
  db: null as unknown,
  queued: [] as EmailToQueue[],
  users: {} as Record<string, string>,
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.db }));
vi.mock("./outbox", () => ({
  queueEmails: async (emails: EmailToQueue[]) => {
    h.queued.push(...emails);
    return emails.map((_, i) => `id${i}`);
  },
}));

const { notifyApplicationSubmitted, notifyApplicationWithdrawn, notifyApplicationsRejected, notifyDeletionRequested, notifySlotsOffered, notifyInterviewCancelled, notifyInterviewResponse, notifyNewLead, sendInviteEmails, sendSecondLookInvite } =
  await import("./notify");

function setDb(tables: Parameters<typeof createQueryMock>[0]) {
  const mock = createQueryMock(tables);
  h.db = Object.assign(mock, {
    auth: {
      admin: {
        getUserById: async (id: string) => ({ data: { user: h.users[id] ? { id, email: h.users[id] } : null } }),
      },
    },
  });
  return mock;
}

const org = { id: "org1", name: "Acme", slug: "acme", branding: { accent: "indigo" } };
const application = {
  id: "app1",
  org_id: "org1",
  job_id: "job1",
  candidate_id: "cand1",
  resume_id: "res1",
  ai_prefilled_fields: ["full_name", "email"],
};

beforeEach(() => {
  h.queued = [];
  h.users = { creator: "creator@acme.co", owner: "owner@acme.co", admin: "admin@acme.co", iv: "iv@acme.co" };
});

describe("notifyApplicationSubmitted", () => {
  const tables = (createdBy: string | null) => ({
    applications: { data: application },
    candidates: { data: { full_name: "Ada Lovelace", email: "ada@example.com", location: "London" } },
    jobs: { data: { title: "Engineer", created_by: createdBy } },
    organizations: { data: org },
    org_members: {
      data: [
        { user_id: "creator", role: "recruiter" },
        { user_id: "owner", role: "owner" },
        { user_id: "admin", role: "admin" },
        { user_id: "iv", role: "interviewer" },
      ],
    },
    profiles: { data: [{ id: "creator", full_name: "Sam Rivera" }] },
  });

  it("confirms to the candidate and alerts whoever posted the job", async () => {
    setDb(tables("creator"));
    await notifyApplicationSubmitted("app1");

    expect(h.queued.map((e) => [e.template, e.to, e.idempotencyKey])).toEqual([
      ["application_received", "ada@example.com", "application.received:app1"],
      ["new_application", "creator@acme.co", "application.new:app1:creator"],
    ]);
    expect(h.queued[0].fromName).toBe("Acme via Wexley");
    expect(h.queued[1].email.text).toContain("Hi Sam,");
    expect(h.queued[1].email.text).toContain("/dashboard/applications/app1");
  });

  it("falls back to owners and admins when the job's creator has left", async () => {
    setDb(tables("someone-gone"));
    await notifyApplicationSubmitted("app1");
    expect(h.queued.slice(1).map((e) => e.to)).toEqual(["owner@acme.co", "admin@acme.co"]);
  });

  it("never throws, even when the database does", async () => {
    h.db = { from: () => { throw new Error("db down"); } };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(notifyApplicationSubmitted("app1")).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    expect(h.queued).toEqual([]);
  });
});

describe("notifyInterviewCancelled", () => {
  const snapshot = {
    id: "iv1",
    createdBy: "owner",
    timeZone: "UTC",
    candidateResponse: null,
    candidateNote: null,
    orgId: "org1",
    orgName: "Acme",
    accent: "#4f46e5",
    logoUrl: null,
    applicationId: "app1",
    title: "Intro",
    start: new Date("2026-12-15T19:00:00Z"),
    durationMinutes: 30,
    meetingUrl: null,
    jobTitle: "Engineer",
    candidate: { name: "Ada", email: "ada@example.com" },
    interviewers: [{ id: "iv", email: "iv@acme.co", name: "Ivy" }],
  };

  it("tells the candidate only if they were told about the interview", async () => {
    setDb({ email_outbox: { data: null }, profiles: { data: [] } });
    await notifyInterviewCancelled(snapshot, { timeZone: "UTC", cancellerId: "owner" });
    expect(h.queued.map((e) => e.to)).toEqual(["iv@acme.co"]);

    h.queued = [];
    setDb({ email_outbox: { data: { id: "sent" } }, profiles: { data: [] } });
    await notifyInterviewCancelled(snapshot, { timeZone: "UTC", cancellerId: "owner" });
    expect(h.queued.map((e) => e.to)).toEqual(["iv@acme.co", "ada@example.com"]);
    const candidate = h.queued[1];
    expect(candidate.replyTo).toBe("owner@acme.co");
    expect(candidate.idempotencyKey).toBe("interview.cancelled:iv1:candidate");
    const ics = Buffer.from(candidate.attachments![0].content, "base64").toString();
    expect(ics).toContain("METHOD:CANCEL");
    expect(ics).toContain("UID:interview-iv1@wexleyhq.com");
  });
});

describe("sendInviteEmails", () => {
  it("emails each invitee once per invitation token, replying to the inviter", async () => {
    setDb({ organizations: { data: org }, profiles: { data: [{ id: "owner", full_name: "Olive Owner" }] } });
    await sendInviteEmails("org1", "owner", [{ email: "new@x.co", role: "interviewer", url: "https://app.test/invite/tok123" }]);
    expect(h.queued).toHaveLength(1);
    expect(h.queued[0]).toMatchObject({ to: "new@x.co", replyTo: "owner@acme.co", idempotencyKey: "invite:tok123" });
    expect(h.queued[0].email.subject).toBe("Olive Owner invited you to join Acme on Wexley");
  });
});

describe("notifyInterviewResponse", () => {
  const tables = (response: string | null, createdBy = "creator") => ({
    interviews: {
      data: {
        id: "iv1",
        org_id: "org1",
        application_id: "app1",
        title: "Intro",
        scheduled_at: "2026-12-15T19:00:00Z",
        duration_minutes: 30,
        interviewer_ids: [],
        meeting_url: null,
        created_by: createdBy,
        time_zone: "America/New_York",
        candidate_response: response,
        candidate_note: response === "reschedule_requested" ? "Thursday morning" : null,
      },
    },
    applications: { data: { candidate_id: "cand1", job_id: "job1" } },
    candidates: { data: { full_name: "Ada Lovelace", email: "ada@example.com" } },
    jobs: { data: { title: "Engineer" } },
    organizations: { data: org },
    org_members: { data: [{ user_id: "creator", role: "recruiter" }, { user_id: "owner", role: "owner" }] },
    profiles: { data: [{ id: "creator", full_name: "Sam Rivera" }] },
  });

  it("tells the scheduler, in their time zone, with replies going to the candidate", async () => {
    setDb(tables("reschedule_requested"));
    await notifyInterviewResponse("iv1");
    expect(h.queued).toHaveLength(1);
    const [email] = h.queued;
    expect(email).toMatchObject({ to: "creator@acme.co", replyTo: "ada@example.com", template: "interview_response" });
    expect(email.email.subject).toBe("New time requested: Ada Lovelace, Intro");
    expect(email.email.text).toContain("2:00 PM EST");
    expect(email.email.text).toContain("Times that work: Thursday morning");
    expect(email.idempotencyKey).toMatch(/^interview\.response:iv1:reschedule_requested:[a-z0-9]+:creator$/);
  });

  it("falls back to owners and admins, and skips interviews without a response", async () => {
    setDb(tables("confirmed", "gone"));
    await notifyInterviewResponse("iv1");
    expect(h.queued.map((e) => e.to)).toEqual(["owner@acme.co"]);

    h.queued = [];
    setDb(tables(null));
    await notifyInterviewResponse("iv1");
    expect(h.queued).toEqual([]);
  });
});

describe("notifyApplicationWithdrawn", () => {
  it("tells the hiring team, including the reason", async () => {
    setDb({
      applications: { data: { ...application, withdrawn_at: "2026-12-12T00:00:00Z", withdrawn_reason: "Took another offer" } },
      candidates: { data: { full_name: "Ada Lovelace" } },
      jobs: { data: { title: "Engineer", created_by: "creator" } },
      organizations: { data: org },
      org_members: { data: [{ user_id: "creator", role: "recruiter" }] },
      profiles: { data: [] },
    });
    await notifyApplicationWithdrawn("app1");
    expect(h.queued).toHaveLength(1);
    expect(h.queued[0]).toMatchObject({ to: "creator@acme.co", idempotencyKey: "application.withdrawn:app1:creator" });
    expect(h.queued[0].email.text).toContain("Their reason: Took another offer");
  });

  it("does nothing unless the application is actually withdrawn", async () => {
    setDb({ applications: { data: { ...application, withdrawn_at: null, withdrawn_reason: null } } });
    await notifyApplicationWithdrawn("app1");
    expect(h.queued).toEqual([]);
  });
});

describe("notifyDeletionRequested", () => {
  const tables = (requestedAt: string | null) => ({
    applications: { data: application },
    candidates: { data: { full_name: "Ada Lovelace", deletion_requested_at: requestedAt } },
    organizations: { data: org },
    org_members: { data: [{ user_id: "creator", role: "recruiter" }, { user_id: "owner", role: "owner" }, { user_id: "admin", role: "admin" }] },
    profiles: { data: [] },
  });

  it("tells only the people who can delete", async () => {
    setDb(tables("2026-12-12T00:00:00Z"));
    await notifyDeletionRequested("app1");
    expect(h.queued.map((e) => [e.to, e.idempotencyKey])).toEqual([
      ["owner@acme.co", "candidate.deletion_requested:app1:owner"],
      ["admin@acme.co", "candidate.deletion_requested:app1:admin"],
    ]);
    expect(h.queued[0].email.subject).toBe("Ada Lovelace asked you to delete their data");
  });

  it("does nothing without a request", async () => {
    setDb(tables(null));
    await notifyDeletionRequested("app1");
    expect(h.queued).toEqual([]);
  });
});

describe("notifyApplicationsRejected", () => {
  const at = "2026-12-11T12:00:00.000Z";
  const rejectedApp = { ...application, withdrawn_at: null, rejection_email: true, rejection_visible_at: at, rejection_feedback: null, rejection_feedback_ai: false, interviews: [] };

  it("holds the email until the rejection becomes visible, using the workspace's message", async () => {
    setDb({
      applications: { data: [rejectedApp, { ...rejectedApp, id: "app2", rejection_email: false }, { ...rejectedApp, id: "app3", withdrawn_at: at }] },
      candidates: { data: [{ id: "cand1", full_name: "Ada Lovelace", email: "ada@example.com" }] },
      jobs: { data: [{ id: "job1", title: "Engineer" }] },
      organizations: { data: { ...org, settings: { rejection_message: "Sorry, {first_name}. {job_title} is filled." } } },
    });
    await notifyApplicationsRejected(["app1", "app2", "app3"]);

    expect(h.queued).toHaveLength(1);
    const [email] = h.queued;
    expect(email.template).toBe("application_rejected");
    expect(email.to).toBe("ada@example.com");
    expect(email.fromName).toBe("Acme via Wexley");
    expect(email.sendAfter?.toISOString()).toBe(at);
    expect(email.applicationId).toBe("app1");
    expect(email.idempotencyKey).toBe(`application.rejected:app1:${Date.parse(at)}`);
    expect(email.email.text).toContain("Sorry, Ada. Engineer is filled.");
  });

  it("adds approved feedback, and offers future roles only to people who were interviewed", async () => {
    const send = async (over: object) => {
      h.queued = [];
      setDb({
        applications: { data: [{ ...rejectedApp, ...over }] },
        candidates: { data: [{ id: "cand1", full_name: "Ada Lovelace", email: "ada@example.com" }] },
        jobs: { data: [{ id: "job1", title: "Engineer" }] },
        organizations: { data: org },
      });
      await notifyApplicationsRejected(["app1"]);
      return h.queued[0].email.text;
    };
    const held = [{ scheduled_at: "2026-01-01T00:00:00Z" }];
    const drafted = await send({ rejection_feedback: "Clear thinking.", rejection_feedback_ai: true, interviews: held });
    expect(drafted).toContain("Clear thinking.");
    expect(drafted).toContain("Drafted with help from AI");
    expect(drafted).toContain("/candidate/applications/app1");
    expect(await send({ rejection_feedback: "Clear thinking.", interviews: held })).not.toContain("AI");
    const plain = await send({ interviews: [{ scheduled_at: null }, { scheduled_at: "2999-01-01T00:00:00Z" }] });
    expect(plain).not.toContain("feedback");
    expect(plain).not.toContain("/candidate/applications/app1");
  });

  it("does nothing for an empty list", async () => {
    setDb({});
    await notifyApplicationsRejected([]);
    expect(h.queued).toHaveLength(0);
  });
});

describe("sendSecondLookInvite", () => {
  const ids = { jobId: "job2", candidateId: "cand1", applicationId: "app1", senderId: "creator" };
  const tables = (candidateOrg = "org1") => ({
    jobs: { data: { title: "Platform Engineer", slug: "platform", org_id: "org1" } },
    candidates: { data: { full_name: "Ada Lovelace", email: "ada@example.com", org_id: candidateOrg } },
    applications: { data: { jobs: { title: "Engineer" } } },
    organizations: { data: org },
    profiles: { data: [] },
  });

  it("links to the job with its source, and to where they can opt out", async () => {
    setDb(tables());
    expect(await sendSecondLookInvite(ids)).toBe("Platform Engineer");
    const [email] = h.queued;
    expect(email).toMatchObject({ template: "second_look_invite", to: "ada@example.com", replyTo: "creator@acme.co", idempotencyKey: "second_look:job2:cand1" });
    // Not a reply to their old application, so it must not count as one.
    expect(email.applicationId).toBeUndefined();
    expect(email.email.text).toContain("/jobs/acme/platform?source=second_look");
    expect(email.email.text).toContain("Stop hearing about other roles");
  });

  it("never crosses workspaces", async () => {
    setDb(tables("org2"));
    expect(await sendSecondLookInvite(ids)).toBeNull();
    expect(h.queued).toEqual([]);
  });
});

describe("notifySlotsOffered", () => {
  it("emails the candidate the offered times, replying to whoever offered them", async () => {
    setDb({
      interviews: {
        data: {
          id: "iv1",
          org_id: "org1",
          application_id: "app1",
          title: "Intro call",
          duration_minutes: 30,
          interviewer_ids: ["creator"],
          slot_options: ["2026-12-15T19:00:00Z", "2026-12-16T19:00:00Z"],
          scheduled_at: null,
        },
      },
      applications: { data: { candidate_id: "cand1", job_id: "job1" } },
      candidates: { data: { full_name: "Ada Lovelace", email: "ada@example.com" } },
      jobs: { data: { title: "Engineer" } },
      organizations: { data: org },
      profiles: { data: [{ id: "creator", full_name: "Sam Rivera" }] },
    });
    await notifySlotsOffered("iv1", { timeZone: "America/New_York", schedulerId: "creator" });
    expect(h.queued).toHaveLength(1);
    const [email] = h.queued;
    expect(email.template).toBe("interview_slots_offered");
    expect(email.to).toBe("ada@example.com");
    expect(email.replyTo).toBe("creator@acme.co");
    expect(email.idempotencyKey).toBe("interview.slots:iv1");
    // Without it, the reply isn't counted.
    expect(email.applicationId).toBe("app1");
    expect(email.email.text).toContain("December 15, 2026 at 2:00 PM EST");
    expect(email.email.text).toContain("/candidate/applications/app1");
  });

  it("sends nothing once a time is set", async () => {
    setDb({ interviews: { data: { id: "iv1", slot_options: ["2026-12-15T19:00:00Z"], scheduled_at: "2026-12-15T19:00:00Z" } } });
    await notifySlotsOffered("iv1", { timeZone: "UTC", schedulerId: "creator" });
    expect(h.queued).toHaveLength(0);
  });
});

describe("notifyNewLead", () => {
  const lead = {
    id: "lead1",
    fullName: "Ada Lovelace",
    email: "Ada@Northwind.example",
    company: "Northwind",
    jobTitle: null,
    companySize: null,
    hiringVolume: null,
    currentAts: null,
    plan: "growth",
    message: "Hi <b>there</b>",
    utm: { source: "google", medium: "cpc", campaign: null },
    referrer: null,
  };

  it("emails sales, with replies going to the lead", async () => {
    await notifyNewLead(lead);
    expect(h.queued).toHaveLength(1);
    const [email] = h.queued;
    expect(email.to).toBe("jlatten@foundryframe.com");
    expect(email.replyTo).toBe("Ada@Northwind.example");
    expect(email.idempotencyKey).toBe("lead.new:lead1");
    expect(email.email.subject).toBe("New demo request: Ada Lovelace (Northwind)");
    expect(email.email.text).toContain("Came from: google / cpc");
    expect(email.email.html).not.toContain("<b>there</b>");
  });

  it("sends to LEAD_NOTIFY_EMAIL when it is set", async () => {
    vi.stubEnv("LEAD_NOTIFY_EMAIL", "sales@wexleyhq.com");
    await notifyNewLead(lead);
    vi.unstubAllEnvs();
    expect(h.queued[0].to).toBe("sales@wexleyhq.com");
  });
});
