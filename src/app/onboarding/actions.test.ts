import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock, headersMock, redirectMock, redirectOf } from "../../../test/mocks";

type User = { id: string; email: string; fullName: string | null; hiringRole: string | null };
type Membership = { orgId: string; orgName: string; orgSlug: string; role: string };

const state = {
  user: null as User | null,
  memberships: [] as Membership[],
  db: createQueryMock(),
  admin: createQueryMock(),
  rpc: vi.fn(),
  updateUser: vi.fn(),
};

vi.mock("next/navigation", () => ({ redirect: (url: string) => redirectMock(url) }));
vi.mock("next/headers", () => ({ headers: async () => headersMock({ origin: "https://app.test" }) }));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => state.user,
  getMemberships: async () => state.memberships,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: state.db.from, rpc: state.rpc, auth: { updateUser: state.updateUser } }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: state.admin.from }) }));

const { saveProfile, checkSlug, createWorkspace, inviteTeam } = await import("./actions");

const ada: User = { id: "user-1", email: "Ada@Example.com", fullName: "Ada", hiringRole: null };
const owner: Membership = { orgId: "org-1", orgName: "Harbor", orgSlug: "harbor", role: "owner" };

beforeEach(() => {
  state.user = ada;
  state.memberships = [];
  state.db = createQueryMock();
  state.admin = createQueryMock();
  state.rpc.mockReset();
  state.updateUser.mockReset().mockResolvedValue({ error: null });
});

describe("signed-out access", () => {
  beforeEach(() => {
    state.user = null;
  });

  it.each([
    ["saveProfile", () => saveProfile({}), "/login?next=%2Fonboarding"],
    ["createWorkspace", () => createWorkspace({}), "/login?next=%2Fonboarding%2Fworkspace"],
    ["inviteTeam", () => inviteTeam({}), "/login?next=%2Fonboarding%2Fteam"],
  ])("%s redirects to sign in", async (_name, run, expected) => {
    expect(await redirectOf(run())).toBe(expected);
  });

  it("checkSlug refuses anonymous lookups", async () => {
    expect(await checkSlug("acme")).toEqual({ available: false, message: "Please sign in again." });
    expect(state.admin.from).not.toHaveBeenCalled();
  });
});

describe("saveProfile", () => {
  it("saves the name to profiles and the rest to user metadata", async () => {
    const url = await redirectOf(saveProfile({ fullName: " Ada L ", hiringRole: "recruiter", hiringPlan: "" }));
    expect(url).toBe("/onboarding/workspace");
    expect(state.db.calls[0]).toEqual({
      table: "profiles",
      ops: [
        ["update", [{ full_name: "Ada L" }]],
        ["eq", ["id", "user-1"]],
      ],
    });
    expect(state.updateUser).toHaveBeenCalledWith({
      data: { full_name: "Ada L", hiring_role: "recruiter", hiring_plan: null },
    });
  });

  it("returns field errors for invalid input", async () => {
    expect(await saveProfile({ fullName: "", hiringRole: "x", hiringPlan: "" })).toEqual({
      fieldErrors: { fullName: "Enter your name", hiringRole: "Choose the closest match" },
    });
    expect(state.updateUser).not.toHaveBeenCalled();
  });

  it("reports a save failure without redirecting", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.db = createQueryMock({ profiles: { error: { message: "boom" } } });
    expect(await saveProfile({ fullName: "Ada", hiringRole: "founder", hiringPlan: "1–5 hires" })).toEqual({
      error: "We couldn't save that. Please try again.",
    });
  });
});

describe("checkSlug", () => {
  it("reports format problems without querying", async () => {
    expect(await checkSlug("-bad")).toEqual({ available: false, message: expect.stringMatching(/lowercase/) });
    expect(await checkSlug("admin")).toEqual({ available: false, message: expect.stringMatching(/reserved/) });
    expect(state.admin.from).not.toHaveBeenCalled();
  });

  it("normalises before looking up", async () => {
    expect(await checkSlug("  Harbor ")).toEqual({ available: true });
    expect(state.admin.calls[0].ops).toContainEqual(["eq", ["slug", "harbor"]]);
  });

  it("reports taken slugs", async () => {
    state.admin = createQueryMock({ organizations: { data: { id: "org-9" } } });
    expect(await checkSlug("harbor")).toEqual({ available: false, message: "That address is taken. Try another." });
  });
});

describe("createWorkspace", () => {
  it("creates the organisation through the RPC and moves on", async () => {
    state.rpc.mockResolvedValue({ data: "org-1", error: null });
    expect(await redirectOf(createWorkspace({ name: " Harbor Labs ", slug: "Harbor-Labs" }))).toBe("/onboarding/team");
    expect(state.rpc).toHaveBeenCalledWith("create_organization", { p_name: "Harbor Labs", p_slug: "harbor-labs" });
  });

  it("maps a unique violation to the slug field", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "duplicate key" } });
    expect(await createWorkspace({ name: "Harbor", slug: "harbor" })).toEqual({
      fieldErrors: { slug: "That address was just taken. Try another." },
    });
  });

  it("hides other database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "internal detail" } });
    expect(await createWorkspace({ name: "Harbor", slug: "harbor" })).toEqual({
      error: "We couldn't create your workspace. Please try again.",
    });
  });

  it("doesn't create a second workspace for an existing owner", async () => {
    state.memberships = [owner];
    expect(await redirectOf(createWorkspace({ name: "Again", slug: "again" }))).toBe("/onboarding/team");
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("validates before doing anything", async () => {
    expect(await createWorkspace({ name: "", slug: "login" })).toEqual({
      fieldErrors: { name: "Enter your company's name", slug: "That address is reserved. Try another." },
    });
    expect(state.rpc).not.toHaveBeenCalled();
  });
});

describe("inviteTeam", () => {
  beforeEach(() => {
    state.memberships = [owner];
  });

  it("sends people without a workspace back to create one", async () => {
    state.memberships = [];
    expect(await redirectOf(inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] }))).toBe(
      "/onboarding/workspace",
    );
  });

  it("doesn't let interviewers or recruiters invite", async () => {
    state.memberships = [{ ...owner, role: "recruiter" }];
    expect(await redirectOf(inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] }))).toBe(
      "/onboarding/workspace",
    );
  });

  it("refuses to invite yourself, whatever the case", async () => {
    expect(
      await inviteTeam({
        invites: [
          { email: "grace@x.co", role: "recruiter" },
          { email: "ADA@example.com", role: "admin" },
        ],
      }),
    ).toEqual({ fieldErrors: { "invites.1.email": "That's you! You're already in." } });
    expect(state.db.from).not.toHaveBeenCalled();
  });

  it("returns schema errors (duplicates, blanks) by row", async () => {
    expect(
      await inviteTeam({
        invites: [
          { email: "grace@x.co", role: "recruiter" },
          { email: "Grace@X.co", role: "admin" },
        ],
      }),
    ).toEqual({ fieldErrors: { "invites.1.email": "Already on the list" } });
  });

  it("replaces open invites in one call and returns links on the request origin", async () => {
    state.rpc.mockResolvedValue({
      data: [
        { email: "grace@x.co", role: "recruiter", token: "a".repeat(64) },
        { email: "linus@x.co", role: "interviewer", token: "b".repeat(64) },
      ],
      error: null,
    });

    const result = await inviteTeam({
      invites: [
        { email: "Grace@X.co", role: "recruiter" },
        { email: "", role: "admin" },
        { email: "linus@x.co", role: "interviewer" },
      ],
    });

    expect(result).toEqual({
      invites: [
        { email: "grace@x.co", role: "recruiter", url: `https://app.test/invite/${"a".repeat(64)}` },
        { email: "linus@x.co", role: "interviewer", url: `https://app.test/invite/${"b".repeat(64)}` },
      ],
    });
    expect(state.rpc).toHaveBeenCalledWith("replace_invitations", {
      p_org: "org-1",
      p_invites: [
        { email: "grace@x.co", role: "recruiter" },
        { email: "linus@x.co", role: "interviewer" },
      ],
    });
    expect(state.db.calls).toHaveLength(0);
  });

  it("only invites into the workspace the user owns", async () => {
    state.memberships = [{ ...owner, orgId: "org-a", role: "admin" }, { ...owner, orgId: "org-b" }];
    state.rpc.mockResolvedValue({ data: [], error: null });
    await inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] });
    expect(state.rpc).toHaveBeenCalledWith("replace_invitations", expect.objectContaining({ p_org: "org-b" }));

    state.memberships = [{ ...owner, orgId: "org-a", role: "admin" }];
    expect(await redirectOf(inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] }))).toBe("/onboarding/workspace");
  });

  it("explains seat limits and existing members", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "53400", message: "Your plan allows 3 seats" } });
    expect((await inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] })).error).toMatch(/^Your plan allows 3 seats\./);
    state.rpc.mockResolvedValue({ data: null, error: { code: "23505", hint: "member", details: "g@x.co", message: "Already a member" } });
    expect(await inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] })).toEqual({ error: "g@x.co is already in this workspace." });
  });

  it("reports insert failures (e.g. RLS) without leaking details", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "row-level security" } });
    expect(await inviteTeam({ invites: [{ email: "g@x.co", role: "recruiter" }] })).toEqual({
      error: "We couldn't create those invitations. Please try again.",
    });
  });
});

