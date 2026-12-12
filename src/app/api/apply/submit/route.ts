import { after, NextResponse } from "next/server";
import { notifyApplicationSubmitted } from "@/lib/email/notify";
import { getOpenJobById } from "@/lib/jobs/public";
import { isTeamApplicant } from "@/lib/jobs/team";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStandardField, submitRequest } from "@/lib/apply/contracts";
import { jsonError } from "@/lib/apply/http";
import { guardPublicRequest } from "@/lib/security/guard";
import { validateAnswers } from "@/lib/apply/answers";
import { validateDemographics } from "@/lib/jobs/demographics";

/** Name the candidate-facing fields that failed, so the form can mark each one. */
function candidateFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const [scope, key] = issue.path;
    if (scope === "fields" && typeof key === "string") errors[key] ??= issue.message;
  }
  return errors;
}

/**
 * Step 3: submit the application. Validation happens here; the write itself is the
 * atomic public.submit_application() database function.
 * Rate-limited and bot-checked before anything else runs.
 */
export async function POST(request: Request) {
  const blocked = await guardPublicRequest(request, "apply-submit", { human: true });
  if (blocked) return blocked;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, "Request body must be JSON");
  }
  const parsed = submitRequest.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = candidateFieldErrors(parsed.error.issues);
    return Object.keys(fieldErrors).length
      ? jsonError(400, "Some details need attention", { fields: fieldErrors })
      : jsonError(400, "Invalid request");
  }
  const { jobId, resumeId, fields, answers, demographics, aiPrefilled, source } = parsed.data;

  const job = await getOpenJobById(jobId);
  if (!job) return jsonError(404, "This job isn't accepting applications");

  // The careers page hides the form from the hiring team; this is the real check.
  if (await isTeamApplicant({ id: job.org_id }, fields.email)) {
    return jsonError(403, "You're on this company's hiring team, so you can't apply to its roles.");
  }

  const checked = validateAnswers(job.form.questions, answers);
  if (!checked.ok) return jsonError(400, "Some answers need attention", { answers: checked.errors });

  const eeo = validateDemographics(job.form.demographics, demographics);
  if (!eeo.ok) return jsonError(400, "Some answers need attention", { demographics: eeo.errors });

  // Only keep AI markers for fields that exist on this form.
  const questionIds = new Set(job.form.questions.map((q) => `q:${q.id}`));
  const prefilled = aiPrefilled.filter((k) => isStandardField(k) || questionIds.has(k));

  const links = Object.fromEntries(
    (["linkedin_url", "github_url", "portfolio_url"] as const)
      .filter((k) => fields[k])
      .map((k) => [k.replace("_url", ""), fields[k]]),
  );

  const { data: applicationId, error } = await createAdminClient().rpc("submit_application", {
    p_job_id: job.id,
    p_resume_id: resumeId,
    p_email: fields.email,
    p_full_name: fields.full_name,
    p_phone: fields.phone,
    p_location: fields.location,
    p_links: links,
    p_answers: checked.answers,
    p_ai_prefilled_fields: prefilled,
    p_source: source ?? "careers_page",
  });

  if (error) {
    if (error.code === "23505") {
      return jsonError(409, "You've already applied to this job with that email.");
    }
    if (error.message.includes("resume_unavailable")) {
      return jsonError(409, "That resume upload has expired. Please upload it again.");
    }
    if (error.message.includes("job_not_open")) {
      return jsonError(404, "This job isn't accepting applications");
    }
    console.error("submit_application failed", error);
    return jsonError(500, "Something went wrong submitting your application");
  }

  // Self-identification goes to its own table, which no staff role can read row by row.
  // It's voluntary data: if saving it fails, the application still stands.
  if (applicationId && Object.keys(eeo.values).length > 0) {
    const { error: eeoError } = await createAdminClient().rpc("record_application_demographics", {
      p_application: applicationId,
      p_values: eeo.values,
    });
    if (eeoError) console.error("record_application_demographics failed", eeoError);
  }

  // Confirmation to the candidate and a heads-up to the team, after the response.
  if (applicationId) after(() => notifyApplicationSubmitted(applicationId));
  return NextResponse.json({ applicationId }, { status: 201 });
}
