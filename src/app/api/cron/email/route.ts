import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { deliverDue, purgeOldEmails, type DeliveryReport } from "@/lib/email/outbox";

/**
 * Retry queued emails that didn't go out straight away, and clear old bodies.
 * Run by Vercel Schedules (vercel.json, "email-outbox"), which sends
 * "Authorization: Bearer $CRON_SECRET". The route is public, so the secret is
 * checked on every request.
 */

export const maxDuration = 60;

const BATCH = 10;
/** Stop starting new batches after this, leaving room for the slowest send (15s timeout). */
const BUDGET_MS = 40_000;

export async function GET(request: Request) {
  if (!authorized(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const started = Date.now();
  const total: DeliveryReport = { sent: 0, retrying: 0, failed: 0 };
  // Small batches until the queue is drained or time runs out; the next run picks up the rest.
  while (Date.now() - started < BUDGET_MS) {
    const report = await deliverDue({ limit: BATCH });
    total.sent += report.sent;
    total.retrying += report.retrying;
    total.failed += report.failed;
    if (report.sent + report.retrying + report.failed < BATCH) break;
  }

  // Cheap and idempotent: only rows that still have a body are touched.
  await purgeOldEmails();
  return NextResponse.json(total);
}

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
