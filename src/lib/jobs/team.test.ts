import { notFound } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ memberships: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getMemberships: h.memberships }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: h.rpc }) }));

const { getTeamMembership, isTeamApplicant } = await import("./team");

const ACME = { orgId: "org-acme", orgName: "Acme", orgSlug: "acme", role: "recruiter" as const };

beforeEach(() => {
  h.memberships.mockResolvedValue([]);
  h.rpc.mockResolvedValue({ data: false, error: null });
});

describe("getTeamMembership", () => {
  it("finds the visitor's membership in this company only", async () => {
    h.memberships.mockResolvedValue([{ ...ACME, orgId: "org-beta", orgSlug: "beta" }, ACME]);
    expect(await getTeamMembership("acme")).toEqual(ACME);
    expect(await getTeamMembership("globex")).toBeNull();
  });

  it("treats a failed lookup as a candidate, so the page still renders", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.memberships.mockRejectedValue(new Error("db down"));
    expect(await getTeamMembership("acme")).toBeNull();
  });
});

describe("getTeamMembership during a prerender", () => {
  it("lets Next.js's own control-flow errors through", async () => {
    h.memberships.mockImplementation(async () => notFound());
    await expect(getTeamMembership("acme")).rejects.toThrow();
  });
});

describe("isTeamApplicant", () => {
  it("catches a signed-in member without checking the email", async () => {
    h.memberships.mockResolvedValue([ACME]);
    expect(await isTeamApplicant({ id: "org-acme" }, "personal@example.com")).toBe(true);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("catches a member applying signed out with their work email", async () => {
    h.rpc.mockResolvedValue({ data: true, error: null });
    expect(await isTeamApplicant({ id: "org-acme" }, "sam@acme.test")).toBe(true);
    expect(h.rpc).toHaveBeenCalledWith("is_org_member_email", { p_org: "org-acme", p_email: "sam@acme.test" });
  });

  it("lets candidates through, including when the check errors", async () => {
    expect(await isTeamApplicant({ id: "org-acme" }, "ada@example.com")).toBe(false);
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.rpc.mockResolvedValue({ data: null, error: { message: "missing function" } });
    expect(await isTeamApplicant({ id: "org-acme" }, "ada@example.com")).toBe(false);
  });
});
