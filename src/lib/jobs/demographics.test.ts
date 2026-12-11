import { describe, expect, it } from "vitest";
import { DECLINED, DEMOGRAPHIC_FIELDS, DEMOGRAPHIC_QUESTIONS, demographicLabel, validateDemographics } from "./demographics";
import { readFormSchema } from "./form-schema";

describe("self-identification questions", () => {
  it("always let the candidate decline", () => {
    for (const field of DEMOGRAPHIC_FIELDS) {
      expect(DEMOGRAPHIC_QUESTIONS[field].options.at(-1)?.value).toBe(DECLINED);
    }
  });

  it("labels stored values for the summary", () => {
    expect(demographicLabel("gender", "non_binary")).toBe("Non-binary");
    expect(demographicLabel("gender", "unknown")).toBe("unknown");
  });
});

describe("validateDemographics", () => {
  it("keeps only the fields the job asks, and leaves out blanks", () => {
    expect(
      validateDemographics(
        { fields: ["gender", "veteran_status"], require_response: false },
        { gender: " female ", veteran_status: "", disability_status: "yes" },
      ),
    ).toEqual({ ok: true, values: { gender: "female" } });
  });

  it("requires a response when asked to, and accepts declining as one", () => {
    const config = { fields: ["gender", "race_ethnicity"] as const, require_response: true };
    expect(validateDemographics({ ...config, fields: [...config.fields] }, { gender: "declined" })).toEqual({
      ok: false,
      errors: { race_ethnicity: "Choose an option, or “I don't wish to answer”." },
    });
    expect(validateDemographics({ ...config, fields: [...config.fields] }, { gender: "declined", race_ethnicity: "declined" })).toEqual({
      ok: true,
      values: { gender: "declined", race_ethnicity: "declined" },
    });
  });

  it("rejects values that aren't options", () => {
    expect(validateDemographics({ fields: ["disability_status"], require_response: false }, { disability_status: "maybe" })).toEqual({
      ok: false,
      errors: { disability_status: "Choose one of the options." },
    });
  });
});

describe("form_schema.demographics", () => {
  it("defaults to asking nothing, and a bad value doesn't break the questions", () => {
    expect(readFormSchema({ questions: [] }).demographics).toEqual({ fields: [], require_response: false });
    const form = readFormSchema({
      questions: [{ id: "why", label: "Why?", type: "short_text" }],
      demographics: { fields: ["shoe_size"] },
    });
    expect(form.questions).toHaveLength(1);
    expect(form.demographics).toEqual({ fields: [], require_response: false });
  });

  it("reads fields in a fixed order", () => {
    expect(readFormSchema({ demographics: { fields: ["disability_status", "gender"], require_response: true } }).demographics).toEqual({
      fields: ["gender", "disability_status"],
      require_response: true,
    });
  });
});
