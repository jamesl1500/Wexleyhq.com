import { NextResponse } from "next/server";
import { getOpenJobById } from "@/lib/jobs/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseRequest, type Prefill } from "@/lib/apply/contracts";
import { jsonError, looksLike, readJson } from "@/lib/apply/http";
import { guardPublicRequest } from "@/lib/security/guard";
import { planIncludes } from "@/lib/billing/plans";
import { normalizeAnswer } from "@/lib/apply/answers";
import { parseResume } from "@/lib/resume/parse";
import type { ExtractionResult } from "@/lib/resume/schema";
import type { JobQuestion, StandardField } from "@/lib/jobs/form-schema";

export const maxDuration = 60;

/**
 * Step 2: read the uploaded resume with Claude and return values to prefill the form.
 * Each resume is parsed at most once; repeat calls return the stored result.
 * Rate-limited; the bot check happened when the upload started.
 */
export async function POST(request: Request) {
  const blocked = await guardPublicRequest(request, "apply-parse", { human: false });
  if (blocked) return blocked;

  const body = await readJson(request, parseRequest);
  if ("response" in body) return body.response;
  const { jobId, resumeId } = body.data;

  const job = await getOpenJobById(jobId);
  if (!job) return jsonError(404, "This job isn't accepting applications");

  const admin = createAdminClient();
  // Autofill for custom questions is a paid feature: on Starter, Claude never sees the questions.
  const { data: org } = await admin.from("organizations").select("plan").eq("id", job.org_id).maybeSingle();
  const questions = planIncludes(org?.plan, "question_autofill") ? job.form.questions : [];

  const { data: resume } = await admin
    .from("resumes")
    .select("id, storage_path, mime_type, parse_status, parsed, candidate_id")
    .eq("id", resumeId)
    .eq("org_id", job.org_id)
    .maybeSingle();

  if (!resume) return jsonError(404, "Resume not found");
  if (resume.candidate_id) return jsonError(409, "This resume was already submitted");

  if (resume.parse_status === "succeeded" && resume.parsed) {
    return NextResponse.json(toPrefill(resume.parsed as ExtractionResult, questions));
  }

  // Claim the resume so concurrent calls don't each pay for a parse.
  const { data: claimed } = await admin
    .from("resumes")
    .update({ parse_status: "processing", parse_error: null })
    .eq("id", resume.id)
    .in("parse_status", ["pending", "failed"])
    .select("id")
    .maybeSingle();
  if (!claimed) return jsonError(409, "This resume is already being read");

  try {
    const { data: file, error: downloadError } = await admin.storage
      .from("resumes")
      .download(resume.storage_path);
    if (downloadError || !file) throw new Error("The upload didn't finish. Try uploading again.");

    const bytes = await file.arrayBuffer();
    if (!looksLike(resume.mime_type, bytes)) {
      throw new Error("That file doesn't look like a PDF or Word document.");
    }

    const { result, rawText, model } = await parseResume({
      file: bytes,
      mimeType: resume.mime_type,
      questions,
    });

    await admin
      .from("resumes")
      .update({ parse_status: "succeeded", parsed: result, raw_text: rawText, parse_model: model })
      .eq("id", resume.id);

    return NextResponse.json(toPrefill(result, questions));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("resume parse failed", { resumeId, message });
    await admin
      .from("resumes")
      .update({ parse_status: "failed", parse_error: message.slice(0, 500) })
      .eq("id", resume.id);
    // The candidate can still fill the form by hand.
    return jsonError(422, "We couldn't read that resume automatically. You can fill in the form yourself.");
  }
}

function toPrefill(result: ExtractionResult, questions: JobQuestion[]): Prefill {
  const r = result.resume;
  const candidates: Record<StandardField, string | null> = {
    full_name: r.full_name,
    email: r.email,
    phone: r.phone,
    location: r.location,
    linkedin_url: normalizeUrl(r.linkedin_url),
    github_url: normalizeUrl(r.github_url),
    portfolio_url: normalizeUrl(r.portfolio_url),
  };

  const fields: Prefill["fields"] = {};
  const prefilled: string[] = [];
  for (const [key, value] of Object.entries(candidates) as [StandardField, string | null][]) {
    const v = value?.trim();
    if (v) {
      fields[key] = v;
      prefilled.push(key);
    }
  }

  const answers: Record<string, string> = {};
  for (const { question_id, answer } of result.answers ?? []) {
    const question = questions.find((q) => q.id === question_id && q.ai_fillable);
    if (!question) continue;
    const value = normalizeAnswer(question, answer);
    if (value !== null) {
      answers[question.id] = value;
      prefilled.push(`q:${question.id}`);
    }
  }

  return { fields, answers, prefilled };
}

function normalizeUrl(value: string | null): string | null {
  const v = value?.trim();
  if (!v) return null;
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    return new URL(withScheme).toString();
  } catch {
    return null;
  }
}
