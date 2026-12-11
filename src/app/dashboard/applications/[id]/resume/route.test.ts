import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../../../test/mocks";
import { APP, ORG_A, asRole, mocks, resetState, state } from "../../../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const { GET } = await import("./route");

const open = (id: string) =>
  GET(new Request(`https://app.test/dashboard/applications/${id}/resume`), {
    params: Promise.resolve({ id }),
  } as Parameters<typeof GET>[1]);

beforeEach(resetState);

describe("GET resume", () => {
  it("redirects staff to a 60-second signed URL", async () => {
    state.db = createQueryMock({ applications: { data: { resumes: { storage_path: `${ORG_A}/r1.pdf`, file_name: "ada.pdf" } } } });
    state.storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: "https://storage.test/signed" }, error: null });

    const res = await open(APP);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("https://storage.test/signed");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(state.storage.createSignedUrl).toHaveBeenCalledWith(`${ORG_A}/r1.pdf`, 60, { download: "ada.pdf" });
    expect(state.db.calls[0].ops).toContainEqual(["eq", ["org_id", ORG_A]]);
  });

  it("404s for interviewers without touching storage", async () => {
    asRole("interviewer");
    expect((await open(APP)).status).toBe(404);
    expect(state.db.calls).toHaveLength(0);
  });

  it("404s for applications RLS hides or that have no resume", async () => {
    state.db = createQueryMock({ applications: { data: null } });
    expect((await open(APP)).status).toBe(404);
    state.db = createQueryMock({ applications: { data: { resumes: null } } });
    expect((await open(APP)).status).toBe(404);
    expect(state.storage.createSignedUrl).not.toHaveBeenCalled();
  });

  it("404s when storage refuses (e.g. the storage policy)", async () => {
    state.db = createQueryMock({ applications: { data: { resumes: { storage_path: "x", file_name: "x.pdf" } } } });
    state.storage.createSignedUrl.mockResolvedValue({ data: null, error: { message: "denied" } });
    expect((await open(APP)).status).toBe(404);
  });

  it("404s for malformed ids", async () => {
    expect((await open("../../secret")).status).toBe(404);
  });
});
