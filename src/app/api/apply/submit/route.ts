import { NextResponse } from "next/server";
import { getOpenJobById } from "@/lib/jobs/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { isStandardField, submitRequest } from "@/lib/apply/contracts";
import { jsonError, readJson } from "@/lib/apply/http";
import { validateAnswers } from "@/lib/apply/answers";

/**
 * Step 3: submit the application. Validation happens here; the write itself is the
 * atomic public.submit_application() database function.
 *
 * TODO before launch: verify a Cloudflare Turnstile token and rate-limit by IP.
 */
export async function POST(request: Request) {
  const body = await readJson(request, submitRequest);
  if ("response" in body) return body.response;
  const { jobId, resumeId, fields, answers, aiPrefilled, source } = body.data;

  const job = await getOpenJobById(jobId);
  if (!job) return jsonError(404, "This job isn't accepting applications");

  const checked = validateAnswers(job.form.questions, answers);
  if (!checked.ok) return jsonError(400, "Some answers need attention", { answers: checked.errors });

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

  return NextResponse.json({ applicationId }, { status: 201 });
}
