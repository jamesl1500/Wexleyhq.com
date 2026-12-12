import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirectOf } from "../../../test/mocks";
import { mocks, resetState, state } from "../../../test/dashboard";

const h = vi.hoisted(() => ({ rpc: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: h.rpc, auth: { signOut: h.signOut } }) }));

const { deleteAccount } = await import("./actions");

beforeEach(() => {
  resetState();
  h.rpc.mockReset().mockResolvedValue({ error: null });
  h.signOut.mockReset().mockResolvedValue({ error: null });
});

describe("deleteAccount", () => {
  it("deletes the account and clears the session", async () => {
    expect(await redirectOf(deleteAccount(" ADA@example.com"))).toBe("/account/deleted");
    expect(h.rpc).toHaveBeenCalledWith("delete_account");
    expect(h.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(state.deleteCookie).toHaveBeenCalledWith("wexley_org");
  });

  it("needs the right email and a session", async () => {
    expect((await deleteAccount("someone@example.com")).error).toMatch(/doesn't match/);
    state.user = null;
    expect((await deleteAccount("ada@example.com")).error).toMatch(/session/);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("stops owners, and keeps them signed in", async () => {
    h.rpc.mockResolvedValue({ error: { code: "55000", hint: "owns_workspace", message: "x" } });
    expect((await deleteAccount("ada@example.com")).error).toMatch(/still own a workspace/);
    expect(h.signOut).not.toHaveBeenCalled();
  });
});
