import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock, redirectOf } from "../../../../test/mocks";
import { JOB, ORG_A, USER, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const { createJob, setJobStatus, updateJob } = await import("./jobs");

const input = {
  title: "Senior Backend Engineer",
  department: "Engineering",
  location: "",
  remoteType: "remote",
  employmentType: "full_time",
  salaryMin: "120,000",
  salaryMax: "150000",
  salaryCurrency: "USD",
  description: "Build things.",
  questions: [{ id: "", label: "Years of Go?", type: "number", required: true, aiFillable: true, options: "" }],
};

beforeEach(resetState);

describe("createJob", () => {
  it("inserts a draft in the active workspace and opens it", async () => {
    state.db = createQueryMock({ jobs: { data: { id: JOB } } });
    expect(await redirectOf(createJob(input))).toBe(`/dashboard/jobs/${JOB}?created=1`);

    const [insert] = state.db.calls[0].ops;
    expect(insert).toEqual([
      "insert",
      [
        {
          title: "Senior Backend Engineer",
          department: "Engineering",
          location: null,
          remote_type: "remote",
          employment_type: "full_time",
          salary_min: 120000,
          salary_max: 150000,
          salary_currency: "USD",
          description: "Build things.",
          reply_within_days: null,
          form_schema: { questions: [{ id: "years_of_go", label: "Years of Go?", type: "number", required: true, ai_fillable: true }] },
          org_id: ORG_A,
          slug: "senior-backend-engineer",
          status: "draft",
          created_by: USER,
        },
      ],
    ]);
  });

  it("tries the next slug when one is taken", async () => {
    state.db = createQueryMock({
      jobs: [{ error: { code: "23505" } }, { error: { code: "23505" } }, { data: { id: JOB } }],
    });
    await redirectOf(createJob(input));
    const slugs = state.db.calls.map((c) => (c.ops[0][1] as [{ slug: string }])[0].slug);
    expect(slugs).toEqual(["senior-backend-engineer", "senior-backend-engineer-2", "senior-backend-engineer-3"]);
  });

  it("ignores status, org and author smuggled into the payload", async () => {
    state.db = createQueryMock({ jobs: { data: { id: JOB } } });
    await redirectOf(createJob({ ...input, status: "open", org_id: "evil", created_by: "evil", slug: "x" }));
    const row = (state.db.calls[0].ops[0][1] as [Record<string, unknown>])[0];
    expect(row).toMatchObject({ status: "draft", org_id: ORG_A, created_by: USER, slug: "senior-backend-engineer" });
  });

  it.each(["hiring_manager", "interviewer"] as const)("refuses %s", async (role) => {
    asRole(role);
    expect(await createJob(input)).toEqual({ error: "You don't have permission to do that." });
    expect(state.db.calls).toHaveLength(0);
  });

  it("returns field errors without writing", async () => {
    expect(await createJob({ ...input, title: "", salaryMax: "100" })).toEqual({
      fieldErrors: { title: "Give the role a title", salaryMax: "Must be at least the minimum" },
    });
    expect(state.db.calls).toHaveLength(0);
  });

  it("hides unexpected database errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.db = createQueryMock({ jobs: { error: { code: "XX000", message: "secret detail" } } });
    expect(await createJob(input)).toEqual({ error: "We couldn't create that job. Please try again." });
  });
});

describe("updateJob", () => {
  it("updates only within the active workspace and keeps the slug", async () => {
    state.db = createQueryMock({ jobs: { data: [{ id: JOB }] } });
    expect(await redirectOf(updateJob(JOB, input))).toBe(`/dashboard/jobs/${JOB}?saved=1`);
    const ops = state.db.calls[0].ops;
    expect(ops[0][0]).toBe("update");
    expect(ops[0][1]).not.toHaveProperty("slug");
    expect(ops[0][1]).not.toHaveProperty("status");
    expect(ops).toContainEqual(["eq", ["org_id", ORG_A]]);
    expect(ops).toContainEqual(["eq", ["id", JOB]]);
  });

  it("reports a job from another workspace as missing", async () => {
    state.db = createQueryMock({ jobs: { data: [] } });
    expect(await updateJob(JOB, input)).toEqual({ error: "That job doesn't exist." });
  });

  it("rejects malformed ids before querying", async () => {
    expect(await updateJob("../../etc", input)).toEqual({ error: "That job doesn't exist." });
    expect(state.db.calls).toHaveLength(0);
  });
});

describe("setJobStatus", () => {
  it("publishes and refreshes", async () => {
    state.db = createQueryMock({ jobs: { data: [{ id: JOB }] } });
    expect(await setJobStatus({ jobId: JOB, status: "open" })).toEqual({});
    expect(state.db.calls[0].ops[0]).toEqual(["update", [{ status: "open" }]]);
    expect(state.db.calls[0].ops).toContainEqual(["eq", ["org_id", ORG_A]]);
    expect(state.refresh).toHaveBeenCalled();
  });

  it("rejects unknown statuses", async () => {
    expect(await setJobStatus({ jobId: JOB, status: "deleted" })).toEqual({ error: "That isn't a valid change." });
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("refuses hiring managers", async () => {
    asRole("hiring_manager");
    expect(await setJobStatus({ jobId: JOB, status: "closed" })).toEqual({ error: "You don't have permission to do that." });
  });
});
