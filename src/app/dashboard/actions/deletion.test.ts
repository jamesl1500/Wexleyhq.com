import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirectOf } from "../../../../test/mocks";
import { ORG_A, ORG_B, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

const h = vi.hoisted(() => ({ cancel: vi.fn(), adminRpc: vi.fn(), drain: vi.fn() }));
vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("@/lib/supabase/server", () => mocks.supabase());
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: h.adminRpc }) }));
vi.mock("@/lib/billing/cancel", () => ({ cancelWorkspaceBilling: h.cancel }));
vi.mock("@/lib/storage/deletions", () => ({ drainFileDeletions: h.drain }));

const { after } = await import("next/server");
const { deleteCandidate, deleteWorkspace } = await import("./deletion");

const CANDIDATE = "72d2f1b5-8394-45c6-9012-7d8e9fa0b1c2";

beforeEach(() => {
  resetState();
  vi.spyOn(console, "error").mockImplementation(() => {});
  h.cancel.mockReset().mockResolvedValue(undefined);
  h.adminRpc.mockReset().mockResolvedValue({ error: null });
});

describe("deleteCandidate", () => {
  it("deletes inside the active workspace, then clears their files", async () => {
    asRole("admin");
    expect(await redirectOf(deleteCandidate(CANDIDATE))).toBe("/dashboard/candidates");
    expect(state.rpc).toHaveBeenCalledWith("delete_candidate", { p_org: ORG_A, p_candidate: CANDIDATE });
    for (const [cb] of vi.mocked(after).mock.calls) await (cb as () => Promise<unknown>)();
    expect(h.drain).toHaveBeenCalled();
  });

  it.each(["recruiter", "hiring_manager", "interviewer"] as const)("is refused for a %s", async (role) => {
    asRole(role);
    expect((await deleteCandidate(CANDIDATE)).error).toMatch(/permission/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("explains a candidate who's already gone", async () => {
    asRole("owner");
    state.rpc.mockResolvedValue({ error: { code: "P0002", message: "x" } });
    expect((await deleteCandidate(CANDIDATE)).error).toMatch(/already be deleted/);
    expect((await deleteCandidate("nope")).error).toMatch(/couldn't find/);
    expect(after).not.toHaveBeenCalled();
  });
});

describe("deleteWorkspace", () => {
  it("cancels billing before deleting, then leaves the workspace", async () => {
    asRole("owner");
    expect(await redirectOf(deleteWorkspace(ORG_A, " harbor "))).toBe("/onboarding");
    expect(h.cancel).toHaveBeenCalledWith(ORG_A);
    expect(h.adminRpc).toHaveBeenCalledWith("delete_organization", { p_org: ORG_A, p_owner: USER });
    expect(h.cancel.mock.invocationCallOrder[0]).toBeLessThan(h.adminRpc.mock.invocationCallOrder[0]);
    expect(state.deleteCookie).toHaveBeenCalledWith("wexley_org");
  });

  it("goes to another workspace if there is one", async () => {
    asRole("owner", [{ orgId: ORG_B, orgName: "Pier", orgSlug: "pier", role: "recruiter" }]);
    expect(await redirectOf(deleteWorkspace(ORG_A, "Harbor"))).toBe("/dashboard");
  });

  it("deletes nothing if the subscription can't be cancelled", async () => {
    asRole("owner");
    h.cancel.mockRejectedValue(new Error("stripe down"));
    expect((await deleteWorkspace(ORG_A, "Harbor")).error).toMatch(/nothing was deleted/);
    expect(h.adminRpc).not.toHaveBeenCalled();
  });

  it("needs the owner, the workspace on screen and its name", async () => {
    asRole("admin");
    expect((await deleteWorkspace(ORG_A, "Harbor")).error).toMatch(/Only the owner/);
    asRole("owner");
    expect((await deleteWorkspace(ORG_B, "Harbor")).error).toMatch(/switched/);
    expect((await deleteWorkspace(ORG_A, "Harbour")).error).toMatch(/doesn't match/);
    expect(h.cancel).not.toHaveBeenCalled();
    expect(h.adminRpc).not.toHaveBeenCalled();
  });

  it("says the plan is cancelled when the delete itself fails", async () => {
    asRole("owner");
    h.adminRpc.mockResolvedValue({ error: { code: "57014", message: "timeout" } });
    expect((await deleteWorkspace(ORG_A, "Harbor")).error).toMatch(/already cancelled/);
    expect(state.deleteCookie).not.toHaveBeenCalled();
  });
});
