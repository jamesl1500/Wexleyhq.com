import { NextResponse } from "next/server";
import { cronAuthorized } from "@/lib/cron";
import { drainFileDeletions } from "@/lib/storage/deletions";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Daily housekeeping, run by Vercel Schedules (vercel.json, "cleanup"):
 * - deletes resumes uploaded more than a day ago that never became part of an
 *   application;
 * - removes the files of deleted resumes and workspaces that are still queued,
 *   including any that failed before;
 * - clears finished rate-limit windows.
 * Safe to run any number of times.
 */

export const maxDuration = 60;

/** How long an unsubmitted upload is kept. Resume ids only live in the open tab, so a day is generous. */
const ABANDONED_AFTER = "24 hours";
const BATCH = 200;
const BUDGET_MS = 20_000;

type CleanupReport = { resumesDeleted: number; filesRemoved: number; filesFailed: number; rateLimitRowsDeleted: number };

export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const report: CleanupReport = { resumesDeleted: 0, filesRemoved: 0, filesFailed: 0, rateLimitRowsDeleted: 0 };
  const started = Date.now();

  // Rows go first (in the database, skipping any a submission is linking right
  // now). Deleting a row queues its file for drainFileDeletions().
  while (Date.now() - started < BUDGET_MS) {
    const { data: paths, error } = await admin.rpc("claim_abandoned_resumes", {
      p_older_than: ABANDONED_AFTER,
      p_limit: BATCH,
    });
    if (error) {
      console.error("claim_abandoned_resumes failed", error);
      break;
    }
    if (!paths?.length) break;
    report.resumesDeleted += paths.length;
    if (paths.length < BATCH) break;
  }

  const files = await drainFileDeletions({ budgetMs: BUDGET_MS });
  report.filesRemoved = files.removed;
  report.filesFailed = files.failed;

  const { data: purged, error: purgeError } = await admin.rpc("purge_rate_limits");
  if (purgeError) console.error("purge_rate_limits failed", purgeError);
  else report.rateLimitRowsDeleted = purged ?? 0;

  return NextResponse.json(report);
}
