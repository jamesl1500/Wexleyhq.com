import { describe, expect, it } from "vitest";
import { toFieldErrors } from "@/lib/auth/schemas";
import { formSchemaSchema } from "@/lib/jobs/form-schema";
import { toJobInput } from "./job-input";
import {
  assignQuestionIds,
  jobSchema,
  jobSlug,
  memberRoleSchema,
  moveSchema,
  noteSchema,
  safeExternalUrl,
  searchTerm,
  toFormSchema,
  type JobInput,
} from "./schemas";

const UUID = "3f2b8c1e-4a5d-4e6f-9a7b-1c2d3e4f5a6b";

const base: JobInput = {
  title: "Senior Backend Engineer",
  department: "",
  location: "",
  remoteType: "",
  employmentType: "full_time",
  salaryMin: "",
  salaryMax: "",
  salaryCurrency: "USD",
  description: "",
  questions: [],
};

function errorsOf(input: unknown) {
  const r = jobSchema.safeParse(input);
  return r.success ? {} : toFieldErrors(r.error);
}

describe("jobSchema", () => {
  it("turns blanks into nulls", () => {
    const job = jobSchema.parse(base);
    expect(job).toMatchObject({
      title: "Senior Backend Engineer",
      department: null,
      location: null,
      remoteType: null,
      employmentType: "full_time",
      salaryMin: null,
      salaryMax: null,
    });
  });

  it("parses salaries with separators", () => {
    const job = jobSchema.parse({ ...base, salaryMin: "120,000", salaryMax: " 150 000 " });
    expect([job.salaryMin, job.salaryMax]).toEqual([120000, 150000]);
  });

  it.each(["12.5", "-1", "abc", "1e6", "9999999999"])("rejects salary %j", (salaryMin) => {
    expect(errorsOf({ ...base, salaryMin })).toEqual({ salaryMin: "Enter a whole number, like 120000" });
  });

  it("requires max >= min", () => {
    expect(errorsOf({ ...base, salaryMin: "150000", salaryMax: "120000" })).toEqual({ salaryMax: "Must be at least the minimum" });
    expect(jobSchema.safeParse({ ...base, salaryMin: "120000", salaryMax: "120000" }).success).toBe(true);
  });

  it("rejects values outside the database enums", () => {
    expect(jobSchema.safeParse({ ...base, remoteType: "moon" }).success).toBe(false);
    expect(jobSchema.safeParse({ ...base, employmentType: "gig" }).success).toBe(false);
    expect(jobSchema.safeParse({ ...base, salaryCurrency: "BTC" }).success).toBe(false);
  });

  it("requires a title and caps lengths", () => {
    expect(errorsOf({ ...base, title: "  " })).toEqual({ title: "Give the role a title" });
    expect(errorsOf({ ...base, title: "x".repeat(201) }).title).toMatch(/200/);
    expect(errorsOf({ ...base, description: "x".repeat(20001) }).description).toMatch(/20,000/);
  });

  describe("questions", () => {
    const q = { id: "", label: "Years of Go?", type: "number", required: true, aiFillable: true, options: "" };

    it("requires two options for multiple choice, and de-duplicates them", () => {
      expect(errorsOf({ ...base, questions: [{ ...q, type: "single_select", options: "Yes" }] })).toEqual({
        "questions.0.options": "Add at least two options, one per line",
      });
      const job = jobSchema.parse({ ...base, questions: [{ ...q, type: "single_select", options: "A\n\n B \nA\nC" }] });
      expect(job.questions[0].optionList).toEqual(["A", "B", "C"]);
    });

    it("rejects bad ids, empty labels and more than 50 questions", () => {
      expect(jobSchema.safeParse({ ...base, questions: [{ ...q, id: "Bad Id!" }] }).success).toBe(false);
      expect(errorsOf({ ...base, questions: [{ ...q, label: "" }] })).toEqual({ "questions.0.label": "Write the question" });
      expect(jobSchema.safeParse({ ...base, questions: Array.from({ length: 51 }, () => q) }).success).toBe(false);
    });
  });
});

describe("question ids and form_schema", () => {
  it("keeps existing ids and derives unique new ones", () => {
    expect(
      assignQuestionIds([
        { id: "", label: "Why us?" },
        { id: "why_us", label: "Original" },
        { id: "", label: "Why us?" },
        { id: "", label: "¿Años de experiencia?" },
        { id: "", label: "!!!" },
      ]),
    ).toEqual(["why_us_2", "why_us", "why_us_3", "anos_de_experiencia", "question"]);
  });

  it("produces a form_schema the careers page accepts", () => {
    const job = jobSchema.parse({
      ...base,
      questions: [
        { id: "", label: "Visa sponsorship needed?", type: "yes_no", required: true, aiFillable: false, options: "ignored" },
        { id: "", label: "Preferred stack", type: "single_select", required: false, aiFillable: true, options: "Go\nRust" },
      ],
    });
    const schema = toFormSchema(job.questions);
    expect(schema).toEqual({
      questions: [
        { id: "visa_sponsorship_needed", label: "Visa sponsorship needed?", type: "yes_no", required: true, ai_fillable: false },
        { id: "preferred_stack", label: "Preferred stack", type: "single_select", required: false, ai_fillable: true, options: ["Go", "Rust"] },
      ],
    });
    expect(formSchemaSchema.safeParse(schema).success).toBe(true);
  });

  it("stores self-identification settings only when something is asked", () => {
    const none = jobSchema.parse({ ...base, questions: [], demographics: { fields: false, requireResponse: undefined } });
    expect(toFormSchema(none.questions, none.demographics)).toEqual({ questions: [] });

    const some = jobSchema.parse({
      ...base,
      questions: [],
      demographics: { fields: ["disability_status", "gender", "gender"], requireResponse: true },
    });
    expect(toFormSchema(some.questions, some.demographics)).toEqual({
      demographics: { fields: ["gender", "disability_status"], require_response: true },
      questions: [],
    });
  });

  it("round-trips through the edit form", () => {
    const input: JobInput = {
      ...base,
      department: "Engineering",
      remoteType: "remote",
      salaryMin: "100000",
      salaryMax: "",
      salaryCurrency: "EUR",
      description: "Line one\nLine two",
      questions: [
        { id: "stack", label: "Preferred stack", type: "single_select", required: true, aiFillable: false, options: "Go\nRust" },
      ],
      demographics: { fields: ["gender", "veteran_status"], requireResponse: true },
      replyWithinDays: "7" as const,
    };
    const parsed = jobSchema.parse(input);
    const stored = {
      title: parsed.title,
      department: parsed.department,
      location: parsed.location,
      remote_type: parsed.remoteType,
      employment_type: parsed.employmentType,
      salary_min: parsed.salaryMin,
      salary_max: parsed.salaryMax,
      salary_currency: parsed.salaryCurrency,
      description: parsed.description,
      reply_within_days: parsed.replyWithinDays,
      form: formSchemaSchema.parse(toFormSchema(parsed.questions, parsed.demographics)),
    };
    expect(toJobInput(stored)).toEqual({ ...input, location: "" });
  });

  it("falls back to USD for currencies the form doesn't offer", () => {
    const job = { ...base, form: { questions: [], demographics: { fields: [], require_response: false } } } as unknown as Parameters<
      typeof toJobInput
    >[0];
    expect(
      toJobInput({ ...job, department: null, location: null, remote_type: null, employment_type: null, salary_min: null, salary_max: null, salary_currency: "XYZ" })
        .salaryCurrency,
    ).toBe("USD");
  });
});

describe("reply promise", () => {
  it("is none unless chosen from the list", () => {
    expect(jobSchema.parse(base).replyWithinDays).toBeNull();
    expect(jobSchema.parse({ ...base, replyWithinDays: "" }).replyWithinDays).toBeNull();
    expect(jobSchema.parse({ ...base, replyWithinDays: "7" }).replyWithinDays).toBe(7);
    expect(jobSchema.safeParse({ ...base, replyWithinDays: "30" }).success).toBe(false);
  });
});

describe("jobSlug", () => {
  it.each([
    ["Senior Backend Engineer", "senior-backend-engineer"],
    ["R&D Lead (Remote)", "r-and-d-lead-remote"],
    ["Développeur·euse", "developpeur-euse"],
    ["🚀🚀", "role"],
  ])("%j -> %j", (title, slug) => {
    expect(jobSlug(title)).toBe(slug);
  });

  it("matches the database's slug constraint", () => {
    const pattern = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;
    for (const t of ["x".repeat(300), "-a-", "Head of People & Culture — EMEA", "a"]) {
      expect(pattern.test(jobSlug(t))).toBe(true);
    }
  });
});

describe("safeExternalUrl", () => {
  it.each([
    ["https://linkedin.com/in/ada", "https://linkedin.com/in/ada"],
    ["github.com/ada", "https://github.com/ada"],
    ["http://ada.dev", "http://ada.dev/"],
  ])("allows %j", (input, expected) => {
    expect(safeExternalUrl(input)).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox",
    "file:///etc/passwd",
    "localhost",
    "",
    "https://",
    null,
    42,
    `https://x.com/${"a".repeat(2000)}`,
  ])("refuses %j", (input) => {
    expect(safeExternalUrl(input)).toBeNull();
  });
});

describe("searchTerm", () => {
  it("keeps names and emails", () => {
    expect(searchTerm("  Ada  Lovelace ")).toBe("Ada Lovelace");
    expect(searchTerm("o'brien+jobs@example.co.uk")).toBe("o'brien+jobs@example.co.uk");
    expect(searchTerm("José Müller")).toBe("José Müller");
  });

  it("strips characters that could break out of a PostgREST or() filter", () => {
    expect(searchTerm("a,email.eq.x)")).toBe("a email.eq.x");
    expect(searchTerm('ada%"*\\(:)')).toBe("ada");
    expect(searchTerm("x),org_id.neq.(y")).toBe("x org_id.neq. y");
    for (const ch of [",", "(", ")", '"', "*", "%", "\\", ":"]) {
      expect(searchTerm(`a${ch}b`)).not.toContain(ch);
    }
  });

  it("caps the length and handles non-strings", () => {
    expect(searchTerm("a".repeat(500))).toHaveLength(100);
    expect(searchTerm(undefined)).toBe("");
    expect(searchTerm(["ada"])).toBe("");
  });
});

describe("action payload schemas", () => {
  it("require real uuids", () => {
    expect(moveSchema.safeParse({ applicationId: UUID, stageId: UUID }).success).toBe(true);
    expect(moveSchema.safeParse({ applicationId: "1 or 1=1", stageId: UUID }).success).toBe(false);
    expect(noteSchema.safeParse({ applicationId: UUID, body: "  " }).success).toBe(false);
    expect(noteSchema.safeParse({ applicationId: UUID, body: "x".repeat(5001) }).success).toBe(false);
  });

  it("never let anyone hand out ownership", () => {
    expect(memberRoleSchema.safeParse({ userId: UUID, role: "owner" }).success).toBe(false);
    expect(memberRoleSchema.safeParse({ userId: UUID, role: "hiring_manager" }).success).toBe(true);
  });
});
