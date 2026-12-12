import { beforeEach, describe, expect, it } from "vitest";
import { vi } from "vitest";
import { createQueryMock } from "../../../../test/mocks";
import { ORG_A, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const { deleteView, saveView } = await import("./views");
const VIEW = "0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a";

beforeEach(resetState);

describe("saveView", () => {
  it("saves your filters in the active workspace", async () => {
    state.db = createQueryMock({ saved_views: { data: { id: VIEW } } });
    expect(await saveView({ name: " Screens ", shared: true, filters: { stage: "screen", q: "" } })).toEqual({ id: VIEW });
    expect(state.db.calls[0].ops[0]).toEqual([
      "insert",
      [{ org_id: ORG_A, user_id: USER, name: "Screens", shared: true, filters: { stage: "screen" } }],
    ]);
    expect(state.refresh).toHaveBeenCalled();
  });

  it("explains the limit", async () => {
    state.db = createQueryMock({ saved_views: { data: null, error: { code: "54000", message: "limit" } } });
    expect((await saveView({ name: "One more", filters: {} })).error).toMatch(/up to 30/);
  });

  it("is staff only", async () => {
    asRole("interviewer");
    expect(await saveView({ name: "x", filters: {} })).toEqual({ error: "You don't have permission to do that." });
  });
});

describe("deleteView", () => {
  it("deletes, and says so when RLS hides someone else's view", async () => {
    state.db = createQueryMock({ saved_views: { data: [{ id: VIEW }] } });
    expect(await deleteView(VIEW)).toEqual({});
    state.db = createQueryMock({ saved_views: { data: [] } });
    expect(await deleteView(VIEW)).toEqual({ error: "You can only delete your own views." });
    expect(await deleteView("nope")).toEqual({ error: "That view doesn't exist." });
  });
});
