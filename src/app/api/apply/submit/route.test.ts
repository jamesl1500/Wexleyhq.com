import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ job: null as unknown, rpc: vi.fn(), team: vi.fn() }));

vi.mock("@/lib/jobs/public", () => ({ getOpenJobById: async () => h.job }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: h.rpc }) }));
vi.mock("@/lib/jobs/team", () => ({ isTeamApplicant: h.team }));

const { POST } = await import("./route");

const JOB = "0b6b8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

function post(body: unknown) {
  return POST(
    new Request("https://app.test/api/apply/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const valid = {
  jobId: JOB,
  resumeId: null,
  fields: { full_name: "Ada Lovelace", email: "ada@example.com", linkedin_url: "linkedin.com/in/ada" },
  answers: { years: "5" },
  aiPrefilled: ["full_name", "q:years", "q:gone", "bogus"],
};

describe("POST /api/apply/submit", () => {
  beforeEach(() => {
    h.team.mockResolvedValue(false);
    h.job = { id: JOB, org_id: "org-1", form: { questions: [{ id: "years", label: "Years", type: "number", required: true, ai_fillable: true }] } };
    h.rpc.mockResolvedValue({ data: "app-1", error: null });
  });

  it("names each candidate field that fails validation", async () => {
    const res = await post({ ...valid, fields: { full_name: " ", email: "nope", portfolio_url: "not a link" } });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.details).toEqual({
      fields: {
        full_name: "Enter your name",
        email: "Enter a valid email",
        portfolio_url: "Enter a valid link, like linkedin.com/in/yourname",
      },
    });
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("rejects malformed requests without field details", async () => {
    expect((await post("{")).status).toBe(400);
    const res = await post({ ...valid, jobId: "not-a-uuid" });
    expect(res.status).toBe(400);
    expect((await res.json()).details).toBeUndefined();
  });

  it("returns answer errors keyed by question id", async () => {
    const res = await post({ ...valid, answers: { years: "lots" } });
    expect(res.status).toBe(400);
    expect((await res.json()).details).toEqual({ answers: { years: "That answer isn't valid for this question." } });
  });

  it("submits normalized values and keeps only known AI markers", async () => {
    const res = await post(valid);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ applicationId: "app-1" });
    expect(h.rpc).toHaveBeenCalledWith(
      "submit_application",
      expect.objectContaining({
        p_full_name: "Ada Lovelace",
        p_links: { linkedin: "https://linkedin.com/in/ada" },
        p_answers: { years: "5" },
        p_ai_prefilled_fields: ["full_name", "q:years"],
        p_source: "careers_page",
      }),
    );
  });

  it("refuses applications from the company's own hiring team", async () => {
    h.team.mockResolvedValue(true);
    const res = await post(valid);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toMatch(/hiring team/);
    expect(h.team).toHaveBeenCalledWith({ id: "org-1" }, "ada@example.com");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("explains duplicates and closed jobs", async () => {
    h.rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "duplicate" } });
    expect((await post(valid)).status).toBe(409);

    h.job = null;
    expect((await post(valid)).status).toBe(404);
  });
});
