import { beforeEach, describe, expect, it, vi } from "vitest";
import { redirectMock, redirectOf } from "../../../../../test/mocks";

const rpc = vi.fn();
const signOut = vi.fn();

vi.mock("next/navigation", () => ({ redirect: (url: string) => redirectMock(url) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, auth: { signOut } }) }));

const { acceptInvite, signOutAndSwitch } = await import("./actions");
const token = "c".repeat(64);

beforeEach(() => {
  rpc.mockReset();
  signOut.mockReset();
});

describe("acceptInvite", () => {
  it("joins and lands on the dashboard", async () => {
    rpc.mockResolvedValue({ data: "org-1", error: null });
    expect(await redirectOf(acceptInvite(token))).toBe("/dashboard?joined=1");
    expect(rpc).toHaveBeenCalledWith("accept_invitation", { p_token: token });
  });

  // Messages exactly as raised by public.accept_invitation().
  it.each([
    ["42501", "Invitation is for a different email", /different email address/],
    ["P0001", "Invitation expired", /expired/],
    ["P0001", "Invitation already used", /already been used/],
    ["P0002", "Invitation not found", /isn't valid/],
  ])("maps %s %j", async (code, message, expected) => {
    rpc.mockResolvedValue({ data: null, error: { code, message } });
    expect((await acceptInvite(token)).error).toMatch(expected);
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("sends signed-out users to sign in and back", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "Not authenticated" } });
    expect(await redirectOf(acceptInvite(token))).toBe(`/login?next=%2Finvite%2F${token}`);
  });

  it("hides unexpected errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "internal" } });
    expect(await acceptInvite(token)).toEqual({ error: "We couldn't accept this invitation. Please try again." });
  });
});

describe("signOutAndSwitch", () => {
  it("signs out and returns to the invite after sign in", async () => {
    signOut.mockResolvedValue({ error: null });
    expect(await redirectOf(signOutAndSwitch(token))).toBe(`/login?next=%2Finvite%2F${token}`);
    expect(signOut).toHaveBeenCalled();
  });
});
