import type { JobFormSchema } from "@/lib/jobs/form-schema";
import { REPLY_PROMISES } from "@/lib/replies";
import { CURRENCIES, type JobInput } from "./schemas";

type StoredJob = {
  title: string;
  department: string | null;
  location: string | null;
  remote_type: string | null;
  employment_type: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  description: string;
  reply_within_days: number | null;
  form: JobFormSchema;
};

/** Turn a saved job back into form values for editing. Inverse of jobSchema + toFormSchema. */
export function toJobInput(job: StoredJob): JobInput {
  return {
    title: job.title,
    department: job.department ?? "",
    location: job.location ?? "",
    remoteType: (job.remote_type ?? "") as JobInput["remoteType"],
    employmentType: (job.employment_type ?? "") as JobInput["employmentType"],
    salaryMin: job.salary_min === null ? "" : String(job.salary_min),
    salaryMax: job.salary_max === null ? "" : String(job.salary_max),
    salaryCurrency: (CURRENCIES as readonly string[]).includes(job.salary_currency)
      ? (job.salary_currency as JobInput["salaryCurrency"])
      : "USD",
    description: job.description,
    replyWithinDays: REPLY_PROMISES.find((p) => p.value === String(job.reply_within_days))?.value ?? "",
    questions: job.form.questions.map((q) => ({
      id: q.id,
      label: q.label,
      type: q.type,
      required: q.required,
      aiFillable: q.ai_fillable,
      options: (q.options ?? []).join("\n"),
    })),
    demographics: {
      fields: job.form.demographics.fields,
      requireResponse: job.form.demographics.require_response,
    },
  };
}
