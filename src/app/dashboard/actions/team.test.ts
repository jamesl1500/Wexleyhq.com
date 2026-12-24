import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock, redirectOf } from "../../../../test/mocks";
import { ORG_A, ORG_B, OTHER, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";
import { DEFAULT_REJECTION_MESSAGE } from "@/lib/dashboard/rejection";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const { changeMemberRole, inviteMember, removeMember, revokeInvite } = await import("./team");
const { leaveWorkspace, switchWorkspace, updateProfile, updateWorkspaceSettings } = await import("./workspace");
const INVITE = "83e302c6-94a5-46d7-a123-8e9fa0b1c2d3";

beforeEach(() => {
  resetState();
  asRole("admin");
});

describe("changeMemberRole", () => {
  it("explains when the plan doesn't include the interviewer role", async () => {
    state.db = createQueryMock({
      org_members: [
        { data: { user_id: OTHER, role: "recruiter" } },
        { error: { code: "53400", hint: "plan_feature", message: "The interviewer role isn't included in your plan" } },
      ],
    });
    expect((await changeMemberRole({ userId: OTHER, role: "interviewer" })).error).toMatch(
      /^The interviewer role isn't included in your plan\. Upgrade/,
    );
  });

  it("changes a teammate's role", async () => {
    state.db = createQueryMock({ org_members: [{ data: { user_id: OTHER, role: "recruiter" } }, { data: [{ user_id: OTHER }] }] });
    expect(await changeMemberRole({ userId: OTHER, role: "hiring_manager" })).toEqual({});
    const update = state.db.calls[1].ops;
    expect(update[0]).toEqual(["update", [{ role: "hiring_manager" }]]);
    expect(update).toContainEqual(["eq", ["org_id", ORG_A]]);
    expect(state.refresh).toHaveBeenCalled();
  });

  it("can't promote anyone to owner", async () => {
    expect(await changeMemberRole({ userId: OTHER, role: "owner" })).toEqual({ error: "That isn't a valid role." });
    expect(state.db.calls).toHaveLength(0);
  });

  it("can't touch the owner", async () => {
    state.db = createQueryMock({ org_members: { data: { user_id: OTHER, role: "owner" } } });
    expect(await changeMemberRole({ userId: OTHER, role: "interviewer" })).toEqual({ error: "You can't change this person's role." });
    expect(state.db.calls).toHaveLength(1);
  });

  it("can't change your own role", async () => {
    state.db = createQueryMock({ org_members: { data: { user_id: USER, role: "admin" } } });
    expect(await changeMemberRole({ userId: USER, role: "interviewer" })).toEqual({ error: "You can't change this person's role." });
  });

  it("reports people from other workspaces as missing", async () => {
    expect(await changeMemberRole({ userId: OTHER, role: "recruiter" })).toEqual({ error: "That person isn't in this workspace." });
  });

  it("is admin-only", async () => {
    asRole("recruiter");
    expect(await changeMemberRole({ userId: OTHER, role: "recruiter" })).toEqual({ error: "You don't have permission to do that." });
  });
});

describe("removeMember", () => {
  it("removes a teammate", async () => {
    state.db = createQueryMock({ org_members: [{ data: { user_id: OTHER, role: "interviewer" } }, { data: [{ user_id: OTHER }] }] });
    expect(await removeMember(OTHER)).toEqual({});
    expect(state.db.calls[1].ops[0]).toEqual(["delete", []]);
  });

  it("can't remove the owner or yourself", async () => {
    state.db = createQueryMock({ org_members: { data: { user_id: OTHER, role: "owner" } } });
    expect((await removeMember(OTHER)).error).toMatch(/can't remove/);
    state.db = createQueryMock({ org_members: { data: { user_id: USER, role: "admin" } } });
    expect((await removeMember(USER)).error).toMatch(/can't remove/);
  });

  it("rejects malformed ids", async () => {
    expect((await removeMember("nope")).error).toMatch(/isn't in this workspace/);
  });
});

describe("inviteMember", () => {
  it("creates an invite link", async () => {
    state.rpc.mockImplementation(async (fn: string) =>
      fn === "org_directory"
        ? { data: [{ email: "ada@example.com" }], error: null }
        : { data: [{ email: "grace@x.co", role: "recruiter", token: "t".repeat(64) }], error: null },
    );
    expect(await inviteMember({ email: " Grace@X.co ", role: "recruiter" })).toEqual({
      invite: { email: "grace@x.co", role: "recruiter", url: `https://app.test/invite/${"t".repeat(64)}` },
    });
    expect(state.rpc).toHaveBeenCalledWith("org_directory", { p_org: ORG_A });
    expect(state.rpc).toHaveBeenCalledWith("replace_invitations", { p_org: ORG_A, p_invites: [{ email: "grace@x.co", role: "recruiter" }] });
  });

  it("refuses yourself and existing members", async () => {
    expect(await inviteMember({ email: "ADA@example.com", role: "admin" })).toEqual({
      fieldErrors: { email: "That's you! You're already in." },
    });
    state.rpc.mockResolvedValue({ data: [{ email: "Grace@X.co" }], error: null });
    expect(await inviteMember({ email: "grace@x.co", role: "admin" })).toEqual({
      fieldErrors: { email: "They're already in this workspace." },
    });
  });

  it("can't invite an owner", async () => {
    expect((await inviteMember({ email: "g@x.co", role: "owner" })).fieldErrors).toHaveProperty("role");
  });
});

describe("revokeInvite", () => {
  it("only deletes open invites in this workspace", async () => {
    state.db = createQueryMock({ org_invitations: { data: [{ id: INVITE }] } });
    expect(await revokeInvite(INVITE)).toEqual({});
    expect(state.db.calls[0].ops).toEqual([
      ["delete", []],
      ["eq", ["org_id", ORG_A]],
      ["eq", ["id", INVITE]],
      ["is", ["accepted_at", null]],
      ["select", ["id"]],
    ]);
  });
});

describe("workspace", () => {
  it("switches only to workspaces you belong to", async () => {
    asRole("admin", [{ orgId: ORG_B, orgName: "B", orgSlug: "b", role: "interviewer" }]);
    expect(await redirectOf(switchWorkspace(ORG_B))).toBe("/dashboard");
    expect(state.setCookie).toHaveBeenCalledWith("wexley_org", ORG_B, expect.objectContaining({ httpOnly: true, sameSite: "lax" }));

    state.setCookie.mockReset();
    asRole("admin");
    expect(await redirectOf(switchWorkspace(ORG_B))).toBe("/dashboard");
    expect(state.setCookie).not.toHaveBeenCalled();
  });

  it("opens a dashboard page after switching, and nothing outside the dashboard", async () => {
    asRole("admin", [{ orgId: ORG_B, orgName: "B", orgSlug: "b", role: "recruiter" }]);
    expect(await redirectOf(switchWorkspace(ORG_B, "/dashboard/jobs/j1"))).toBe("/dashboard/jobs/j1");
    expect(await redirectOf(switchWorkspace(ORG_B, "/candidate"))).toBe("/dashboard");
    expect(await redirectOf(switchWorkspace(ORG_B, "/dashboardx"))).toBe("/dashboard");
    expect(await redirectOf(switchWorkspace(ORG_B, "//evil.example/dashboard"))).toBe("/dashboard");
  });

  it("saves workspace settings (admins only)", async () => {
    state.db = createQueryMock({ organizations: { data: [{ id: ORG_A }] } });
    const input = {
      name: "  Harbor Labs ",
      website: "harbor.dev",
      intro: " We build boats. ",
      accent: "teal",
      showSalary: false,
      showResponseRecord: true,
      defaultInterviewMinutes: "60",
    };
    expect(await updateWorkspaceSettings(input)).toEqual({ saved: true });
    expect(state.db.calls[0].ops[0]).toEqual(["select", ["branding"]]);
    expect(state.db.calls[1].ops).toEqual([
      [
        "update",
        [
          {
            name: "Harbor Labs",
            branding: { accent: "teal", intro: "We build boats.", website: "https://harbor.dev/", logo_path: null, cover_path: null },
            settings: { show_salary: false, show_response_record: true, default_interview_minutes: 60, rejection_message: null },
          },
        ],
      ],
      ["eq", ["id", ORG_A]],
      ["select", ["id"]],
    ]);

    asRole("recruiter");
    expect(await updateWorkspaceSettings({ ...input, name: "Pwned" })).toEqual({ error: "You don't have permission to do that." });
  });

  it("stores a custom rejection email, and nothing when it matches the default", async () => {
    const base = { name: "Harbor", website: "", intro: "", accent: "teal", showSalary: true, defaultInterviewMinutes: "45" };
    state.db = createQueryMock({ organizations: { data: [{ id: ORG_A }] } });
    await updateWorkspaceSettings({ ...base, rejectionMessage: "  Thanks, {first_name}.  " });
    const saved = (state.db.calls[1].ops[0][1] as { settings: Record<string, unknown> }[])[0].settings;
    expect(saved.rejection_message).toBe("Thanks, {first_name}.");

    state.db = createQueryMock({ organizations: { data: [{ id: ORG_A }] } });
    await updateWorkspaceSettings({ ...base, rejectionMessage: DEFAULT_REJECTION_MESSAGE });
    const reset = (state.db.calls[1].ops[0][1] as { settings: Record<string, unknown> }[])[0].settings;
    expect(reset.rejection_message).toBeNull();
  });

  it("keeps the logo and cover photo when saving the rest", async () => {
    const org = ORG_A;
    asRole("owner");
    const logo = `${org}/logo-0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a.png`;
    state.db = createQueryMock({ organizations: { data: { id: org, branding: { accent: "teal", logo_path: logo } } } });
    await updateWorkspaceSettings({ name: "Harbor", website: "", intro: "", accent: "blue", showSalary: true, defaultInterviewMinutes: "45" });
    const branding = (state.db.calls[1].ops[0][1] as { branding: Record<string, unknown> }[])[0].branding;
    expect(branding).toMatchObject({ accent: "blue", logo_path: logo, cover_path: null });
  });

  it("rejects unsafe links and unknown settings", async () => {
    const res = await updateWorkspaceSettings({
      name: "Harbor",
      website: "javascript:alert(1)",
      intro: "",
      accent: "neon",
      showSalary: true,
      defaultInterviewMinutes: "7",
    });
    expect(Object.keys(res.fieldErrors ?? {}).sort()).toEqual(["accent", "defaultInterviewMinutes", "website"]);
    expect(state.db.calls).toHaveLength(0);
  });
});

describe("profile", () => {
  it("updates your name and hiring role (any member)", async () => {
    asRole("interviewer");
    state.db = createQueryMock({ profiles: { data: null } });
    expect(await updateProfile({ fullName: " Ada King ", hiringRole: "hiring_manager" })).toEqual({ saved: true });
    expect(state.db.calls[0].ops).toEqual([
      ["update", [{ full_name: "Ada King" }]],
      ["eq", ["id", USER]],
    ]);
    expect(state.updateUser).toHaveBeenCalledWith({ data: { full_name: "Ada King", hiring_role: "hiring_manager" } });
  });
});

describe("leaveWorkspace", () => {
  it("leaves and clears the active workspace", async () => {
    asRole("recruiter");
    expect(await redirectOf(leaveWorkspace())).toBe("/onboarding");
    expect(state.rpc).toHaveBeenCalledWith("leave_organization", { p_org: ORG_A });
    expect(state.deleteCookie).toHaveBeenCalledWith("wexley_org");

    asRole("recruiter", [{ orgId: ORG_B, orgName: "B", orgSlug: "b", role: "admin" }]);
    expect(await redirectOf(leaveWorkspace())).toBe("/dashboard");
  });

  it("explains when you've already been removed", async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "Not a member" } });
    expect(await leaveWorkspace()).toEqual({ error: "You're no longer a member of this workspace." });
    expect(state.deleteCookie).not.toHaveBeenCalled();
  });

  it("won't let the owner leave", async () => {
    asRole("owner");
    expect(await leaveWorkspace()).toEqual({ error: "Owners can't leave their workspace." });
    expect(state.rpc).not.toHaveBeenCalled();
  });
});
