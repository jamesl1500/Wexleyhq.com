import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../test/mocks";
import { APP, ORG_A, STAGE, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const { addNote, deleteNote, moveApplication } = await import("./applications");
const NOTE = "72d2f1b5-8394-45c6-9012-7d8e9fa0b1c2";

beforeEach(resetState);

describe("moveApplication", () => {
  it("moves through the atomic RPC and refreshes", async () => {
    expect(await moveApplication({ applicationId: APP, stageId: STAGE, reason: "  Timing  " })).toEqual({});
    expect(state.rpc).toHaveBeenCalledWith("move_application", { p_application: APP, p_stage: STAGE, p_reason: "Timing" });
    expect(state.refresh).toHaveBeenCalled();
  });

  it("allows hiring managers", async () => {
    asRole("hiring_manager");
    expect(await moveApplication({ applicationId: APP, stageId: STAGE })).toEqual({});
  });

  it("refuses interviewers before reaching the database", async () => {
    asRole("interviewer");
    expect(await moveApplication({ applicationId: APP, stageId: STAGE })).toEqual({ error: "You don't have permission to do that." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it("rejects malformed ids", async () => {
    expect(await moveApplication({ applicationId: "x", stageId: STAGE })).toEqual({ error: "That isn't a valid move." });
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["P0002", /no longer exists/],
    ["42501", /permission/],
  ])("maps %s", async (code, message) => {
    state.rpc.mockResolvedValue({ error: { code, message: "x" } });
    expect((await moveApplication({ applicationId: APP, stageId: STAGE })).error).toMatch(message);
    expect(state.refresh).not.toHaveBeenCalled();
  });
});

describe("notes", () => {
  it("writes the note as the current user in the active workspace", async () => {
    expect(await addNote({ applicationId: APP, body: "  Strong systems design.  " })).toEqual({});
    expect(state.db.calls[0]).toEqual({
      table: "notes",
      ops: [["insert", [{ org_id: ORG_A, application_id: APP, author_id: USER, body: "Strong systems design." }]]],
    });
  });

  it("lets interviewers try (RLS decides), and reports a refusal", async () => {
    asRole("interviewer");
    state.db = createQueryMock({ notes: { error: { code: "42501", message: "row-level security" } } });
    expect(await addNote({ applicationId: APP, body: "Hi" })).toEqual({ error: "You can't add notes to this application." });
  });

  it("validates the body", async () => {
    expect(await addNote({ applicationId: APP, body: " " })).toEqual({ fieldErrors: { body: "Write a note first" } });
  });

  it("deletes only within the workspace and reports notes it couldn't delete", async () => {
    state.db = createQueryMock({ notes: { data: [] } });
    expect(await deleteNote(NOTE)).toEqual({ error: "You can only delete your own notes." });
    expect(state.db.calls[0].ops).toEqual([
      ["delete", []],
      ["eq", ["org_id", ORG_A]],
      ["eq", ["id", NOTE]],
      ["select", ["id"]],
    ]);

    state.db = createQueryMock({ notes: { data: [{ id: NOTE }] } });
    expect(await deleteNote(NOTE)).toEqual({});
  });
});
