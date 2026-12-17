import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { JobQuestion } from "@/lib/jobs/form-schema";
import { buildExtractionSchema, fromWire } from "./schema";

const question = { id: "q1", label: "Years with Kubernetes", type: "text", ai_fillable: true } as unknown as JobQuestion;

/** The API's limit is 16 parameters whose type is a union (nullable, anyOf). */
function unions(node: unknown): number {
  if (Array.isArray(node)) return node.reduce<number>((n, v) => n + unions(v), 0);
  if (!node || typeof node !== "object") return 0;
  const o = node as Record<string, unknown>;
  const own = Array.isArray(o.type) || "anyOf" in o ? 1 : 0;
  return own + Object.values(o).reduce<number>((n, v) => n + unions(v), 0);
}

describe("extraction schema", () => {
  it.each([[[]], [[question]]])("stays under the API's limit on union types (%#)", (questions) => {
    expect(unions(z.toJSONSchema(buildExtractionSchema(questions)))).toBeLessThanOrEqual(16);
  });
});

describe("fromWire", () => {
  it("turns empty strings and -1 back into null", () => {
    const wire = {
      resume: {
        full_name: "Priya Raman", email: "", phone: "", location: "Denver, CO", linkedin_url: "", github_url: "",
        portfolio_url: "", headline: "", summary: "", total_years_experience: -1,
        work_history: [{ company: "Acme", title: "Engineer", location: "", start_date: "2020-01", end_date: "", is_current: true, highlights: [] }],
        education: [{ school: "MIT", degree: "", field_of_study: "", graduation_year: "2019" }],
        skills: ["Go"], certifications: [],
      },
      answers: [{ question_id: "q1", answer: "" }, { question_id: "q1", answer: "5" }],
    };
    const out = fromWire(wire);
    expect(out.resume.email).toBeNull();
    expect(out.resume.full_name).toBe("Priya Raman");
    expect(out.resume.total_years_experience).toBeNull();
    expect(out.resume.work_history[0]).toMatchObject({ location: null, start_date: "2020-01", end_date: null });
    expect(out.resume.education[0]).toMatchObject({ degree: null, graduation_year: "2019" });
    expect(out.answers?.map((a) => a.answer)).toEqual([null, "5"]);
  });
});
