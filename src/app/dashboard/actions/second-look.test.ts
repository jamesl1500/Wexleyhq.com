import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../test/mocks";
import { APP, JOB, OTHER, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());
const h = vi.hoisted(() => ({ send: vi.fn(), admin: null as unknown }));
vi.mock("@/lib/email/notify", () => ({ sendSecondLookInvite: h.send }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => h.admin }));

const { inviteSecondLook } = await import("./second-look");
const input = { jobId: JOB, candidateId: OTHER };
let admin: ReturnType<typeof createQueryMock>;

const rpc = (invite: object = { data: true, error: null }, people: object[] = [{ candidate_id: OTHER, application_id: APP }]) =>
  state.rpc.mockImplementation(async (fn: string) => (fn === "second_look" ? { data: people, error: null } : invite));

beforeEach(() => {
  resetState();
  h.send.mockReset().mockResolvedValue("Platform Engineer");
  h.admin = admin = createQueryMock();
  rpc();
});

describe("inviteSecondLook", () => {
  it("records, emails and logs the invitation", async () => {
    expect(await inviteSecondLook(input)).toEqual({});
    expect(state.rpc).toHaveBeenCalledWith("invite_second_look", { p_job: JOB, p_candidate: OTHER });
    expect(h.send).toHaveBeenCalledWith({ jobId: JOB, candidateId: OTHER, applicationId: APP, senderId: USER });
    expect(state.db.calls[0].ops[0]).toEqual(["insert", [expect.objectContaining({ type: "candidate.second_look", payload: { job: "Platform Engineer" } })]]);
  });

  it("doesn't email someone who isn't listed, was already invited, or for interviewers", async () => {
    rpc(undefined, []);
    expect((await inviteSecondLook(input)).error).toMatch(/no longer available/);
    rpc({ data: false, error: null });
    expect((await inviteSecondLook(input)).error).toMatch(/already invited/);
    rpc({ data: null, error: { code: "P0002", message: "x" } });
    expect((await inviteSecondLook(input)).error).toMatch(/no longer available/);
    asRole("interviewer");
    expect((await inviteSecondLook(input)).error).toMatch(/permission/);
    expect(h.send).not.toHaveBeenCalled();
  });

  it("takes the record back when the email couldn't be queued, so they can retry", async () => {
    h.send.mockResolvedValue(null);
    expect((await inviteSecondLook(input)).error).toMatch(/couldn't send/);
    expect(admin.calls[0]).toMatchObject({ table: "second_look_invites" });
    expect(admin.calls[0].ops[0][0]).toBe("delete");
    expect(state.db.calls).toEqual([]);
  });
});
