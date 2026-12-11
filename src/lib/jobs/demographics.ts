import { z } from "zod";

/**
 * Voluntary self-identification (EEO) questions a job can ask.
 *
 * Answers are voluntary by law in the US: every question includes "I don't wish
 * to answer", and a job can at most require that the candidate picks *something*.
 * They are stored apart from the application (public.application_demographics),
 * never shown on an application, never sent to AI, and reported to owners and
 * admins only as totals.
 *
 * The categories follow the US EEO-1 and VEVRAA/Section 503 self-identification
 * forms. Federal contractors must also show the official OFCCP disability form
 * (CC-305) text; these are shortened versions.
 */

export const DEMOGRAPHIC_FIELDS = ["gender", "race_ethnicity", "veteran_status", "disability_status"] as const;
export type DemographicField = (typeof DEMOGRAPHIC_FIELDS)[number];

export const DECLINED = "declined";
const DECLINE_LABEL = "I don't wish to answer";

type Option = { value: string; label: string };

export const DEMOGRAPHIC_QUESTIONS: Record<DemographicField, { label: string; shortLabel: string; options: Option[] }> = {
  gender: {
    label: "Gender",
    shortLabel: "Gender",
    options: [
      { value: "female", label: "Female" },
      { value: "male", label: "Male" },
      { value: "non_binary", label: "Non-binary" },
      { value: DECLINED, label: DECLINE_LABEL },
    ],
  },
  race_ethnicity: {
    label: "Race or ethnicity",
    shortLabel: "Race/ethnicity",
    options: [
      { value: "american_indian_alaska_native", label: "American Indian or Alaska Native" },
      { value: "asian", label: "Asian" },
      { value: "black", label: "Black or African American" },
      { value: "hispanic_latino", label: "Hispanic or Latino" },
      { value: "native_hawaiian_pacific_islander", label: "Native Hawaiian or Other Pacific Islander" },
      { value: "white", label: "White" },
      { value: "two_or_more", label: "Two or more races" },
      { value: DECLINED, label: DECLINE_LABEL },
    ],
  },
  veteran_status: {
    label: "Veteran status",
    shortLabel: "Veteran status",
    options: [
      { value: "protected_veteran", label: "I identify as one or more of the classifications of protected veteran" },
      { value: "not_protected_veteran", label: "I am not a protected veteran" },
      { value: DECLINED, label: DECLINE_LABEL },
    ],
  },
  disability_status: {
    label: "Disability status",
    shortLabel: "Disability",
    options: [
      { value: "yes", label: "Yes, I have a disability (or previously had a disability)" },
      { value: "no", label: "No, I don't have a disability" },
      { value: DECLINED, label: DECLINE_LABEL },
    ],
  },
};

/** What a job asks, stored in jobs.form_schema.demographics. */
export const demographicsConfigSchema = z.object({
  fields: z
    .array(z.enum(DEMOGRAPHIC_FIELDS))
    .max(DEMOGRAPHIC_FIELDS.length)
    .default([])
    // Stored in a fixed order, without repeats.
    .transform((fields) => DEMOGRAPHIC_FIELDS.filter((f) => fields.includes(f))),
  /** The candidate must pick an option, which may be "I don't wish to answer". */
  require_response: z.boolean().default(false),
});

export type DemographicsConfig = z.output<typeof demographicsConfigSchema>;
export const NO_DEMOGRAPHICS: DemographicsConfig = { fields: [], require_response: false };

export type DemographicAnswers = Partial<Record<DemographicField, string>>;

export const REQUIRED_RESPONSE_MESSAGE = "Choose an option, or “I don't wish to answer”.";

export type DemographicsValidation =
  | { ok: true; values: DemographicAnswers }
  | { ok: false; errors: Partial<Record<DemographicField, string>> };

/**
 * Check submitted answers against what the job asks. Fields the job doesn't ask
 * are dropped; blanks are left out unless a response is required.
 */
export function validateDemographics(config: DemographicsConfig, submitted: Record<string, unknown>): DemographicsValidation {
  const values: DemographicAnswers = {};
  const errors: Partial<Record<DemographicField, string>> = {};
  for (const field of config.fields) {
    const raw = submitted[field];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) {
      if (config.require_response) errors[field] = REQUIRED_RESPONSE_MESSAGE;
      continue;
    }
    if (DEMOGRAPHIC_QUESTIONS[field].options.some((o) => o.value === value)) values[field] = value;
    else errors[field] = "Choose one of the options.";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, values };
}

/** Label for a stored value, for the admin summary. */
export function demographicLabel(field: DemographicField, value: string): string {
  return DEMOGRAPHIC_QUESTIONS[field].options.find((o) => o.value === value)?.label ?? value;
}
