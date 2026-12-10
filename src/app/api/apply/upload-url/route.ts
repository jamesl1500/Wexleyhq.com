import { NextResponse } from "next/server";
import { getOpenJobById } from "@/lib/jobs/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { uploadUrlRequest, type UploadUrlResponse } from "@/lib/apply/contracts";
import { jsonError, readJson } from "@/lib/apply/http";

/**
 * Step 1 of the apply flow: register a resume and hand back a one-time signed
 * upload URL so the browser uploads straight to private storage.
 *
 * TODO before launch: verify a Cloudflare Turnstile token and rate-limit by IP.
 */
export async function POST(request: Request) {
  const body = await readJson(request, uploadUrlRequest);
  if ("response" in body) return body.response;
  const { jobId, fileName, mimeType, size } = body.data;

  const job = await getOpenJobById(jobId);
  if (!job) return jsonError(404, "This job isn't accepting applications");

  const admin = createAdminClient();
  const resumeId = crypto.randomUUID();
  const ext = mimeType === "application/pdf" ? "pdf" : "docx";
  const path = `${job.org_id}/${resumeId}.${ext}`;

  const { error: insertError } = await admin.from("resumes").insert({
    id: resumeId,
    org_id: job.org_id,
    storage_path: path,
    file_name: fileName,
    mime_type: mimeType,
    size_bytes: size,
  });
  if (insertError) {
    console.error("resume insert failed", insertError);
    return jsonError(500, "Could not start the upload");
  }

  const { data, error } = await admin.storage.from("resumes").createSignedUploadUrl(path);
  if (error || !data) {
    console.error("signed upload url failed", error);
    return jsonError(500, "Could not start the upload");
  }

  return NextResponse.json<UploadUrlResponse>({ resumeId, path, token: data.token });
}
