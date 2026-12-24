import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirectOf } from "../../../test/mocks";
import { NotFoundError, ORG_A, ORG_B, asRole, mocks, resetState, state } from "../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());

const { ACTIVE_ORG_COOKIE, actionContext, getDashboardContext, requireRole } = await import("./context");

const second = { orgId: ORG_B, orgName: "Second", orgSlug: "second", role: "admin" as const };

beforeEach(resetState);

describe("getDashboardContext", () => {
  it("sends signed-out visitors to sign in and back", async () => {
    state.user = null;
    expect(await redirectOf(getDashboardContext("/dashboard/jobs"))).toBe("/login?next=%2Fdashboard%2Fjobs");
  });

  it("sends people without a workspace to onboarding", async () => {
    state.memberships = [];
    expect(await redirectOf(getDashboardContext())).toBe("/onboarding");
  });

  it("sends candidates to their applications, not to workspace setup", async () => {
    state.memberships = [];
    state.user!.isCandidate = true;
    expect(await redirectOf(getDashboardContext())).toBe("/candidate");
  });

  it("defaults to the first workspace", async () => {
    asRole("recruiter", [second]);
    expect((await getDashboardContext()).org.orgId).toBe(ORG_A);
  });

  it("uses the workspace chosen in the cookie", async () => {
    asRole("recruiter", [second]);
    state.cookies.set(ACTIVE_ORG_COOKIE, ORG_B);
    const ctx = await getDashboardContext();
    expect(ctx.org).toEqual(second);
    expect(ctx.memberships).toHaveLength(2);
  });

  it("ignores a cookie naming a workspace the user isn't in", async () => {
    state.cookies.set(ACTIVE_ORG_COOKIE, ORG_B);
    expect((await getDashboardContext()).org.orgId).toBe(ORG_A);
  });
});

describe("requireRole", () => {
  it.each([
    ["member", "interviewer", true],
    ["staff", "hiring_manager", true],
    ["staff", "interviewer", false],
    ["jobs", "recruiter", true],
    ["jobs", "hiring_manager", false],
    ["admin", "admin", true],
    ["admin", "recruiter", false],
  ] as const)("%s page as %s -> allowed: %s", async (requirement, role, allowed) => {
    asRole(role);
    const run = requireRole(requirement);
    if (allowed) await expect(run).resolves.toMatchObject({ org: { role } });
    else await expect(run).rejects.toBeInstanceOf(NotFoundError);
  });

  it("returns an error object for Server Functions instead of a 404", async () => {
    asRole("interviewer");
    expect(await actionContext("staff")).toEqual({ error: "You don't have permission to do that." });
  });
});
