import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const BATCH = 200;

/**
 * Remove the storage files left behind by deleted rows. The database queues
 * them (triggers on resumes and organizations) in the same transaction as the
 * delete, so nothing is forgotten: a file that can't be removed now stays
 * queued, and the daily cleanup job tries again. Never throws.
 */
export async function drainFileDeletions({ budgetMs = 20_000 } = {}): Promise<{ removed: number; failed: number }> {
  const report = { removed: 0, failed: 0 };
  const started = Date.now();
  try {
    const admin = createAdminClient();
    while (Date.now() - started < budgetMs) {
      const { data: files, error } = await admin.rpc("pending_file_deletions", { p_limit: BATCH });
      if (error) throw error;
      if (!files?.length) break;

      const done: number[] = [];
      for (const bucket of new Set(files.map((f) => f.bucket))) {
        const batch = files.filter((f) => f.bucket === bucket);
        // Files that are already gone count as removed.
        const { error: removeError } = await admin.storage.from(bucket).remove(batch.map((f) => f.path));
        if (removeError) {
          report.failed += batch.length;
          console.error("files not removed, will retry", { bucket, count: batch.length, message: removeError.message });
        } else {
          done.push(...batch.map((f) => f.id));
        }
      }
      if (done.length) {
        const { error: finishError } = await admin.rpc("finish_file_deletions", { p_ids: done });
        if (finishError) throw finishError;
        report.removed += done.length;
      }
      // Whatever failed is still at the front of the queue; leave it for the next run.
      if (report.failed > 0 || files.length < BATCH) break;
    }
  } catch (error) {
    console.error("file deletions failed, will retry", error);
  }
  return report;
}
