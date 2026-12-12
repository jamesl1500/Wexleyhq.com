import "server-only";
import { timingSafeEqual } from "node:crypto";

/**
 * Scheduled routes are public URLs. Vercel Schedules sends
 * "Authorization: Bearer $CRON_SECRET", checked here in constant time.
 * Without CRON_SECRET nothing is authorized.
 */
export function cronAuthorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
