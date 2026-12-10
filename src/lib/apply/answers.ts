import type { JobQuestion } from "@/lib/jobs/form-schema";

/**
 * Normalize one answer for a question. Returns null when the value does not fit
 * the question (wrong option, not a number, etc.). Shared by the AI prefill path
 * and the submit path so both apply the same rules.
 */
export function normalizeAnswer(question: JobQuestion, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;

  switch (question.type) {
    case "yes_no": {
      const v = text.toLowerCase();
      return v === "yes" || v === "no" ? v : null;
    }
    case "single_select": {
      const match = question.options?.find((o) => o.toLowerCase() === text.toLowerCase());
      return match ?? null;
    }
    case "number": {
      const n = Number(text.replace(/,/g, ""));
      return Number.isFinite(n) ? String(n) : null;
    }
    case "short_text":
      return text.slice(0, 500);
    case "long_text":
      return text.slice(0, 5000);
  }
}

export type AnswerValidation =
  | { ok: true; answers: Record<string, string> }
  | { ok: false; errors: Record<string, string> };

/** Validate submitted answers against the job's questions. Unknown ids are dropped. */
export function validateAnswers(
  questions: JobQuestion[],
  submitted: Record<string, unknown>,
): AnswerValidation {
  const answers: Record<string, string> = {};
  const errors: Record<string, string> = {};

  for (const q of questions) {
    const raw = submitted[q.id];
    const value = normalizeAnswer(q, raw);
    const provided = raw !== undefined && raw !== null && String(raw).trim() !== "";

    if (value !== null) {
      answers[q.id] = value;
    } else if (provided) {
      errors[q.id] = "That answer isn't valid for this question.";
    } else if (q.required) {
      errors[q.id] = "This question is required.";
    }
  }

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, answers };
}
