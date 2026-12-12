import "server-only";
import { createHmac } from "node:crypto";
import { jsonError } from "@/lib/apply/http";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Per-IP rate limits for the public endpoints, counted in Postgres
 * (public.rate_limit_hit) so there's no extra service to run.
 *
 * The IP is never stored: the key is an HMAC of it, so the table can't be
 * turned back into a list of visitors. If the database can't be reached the
 * request is allowed: a candidate shouldn't lose an application to an outage
 * in a safety net.
 */

export type Window = { limit: number; seconds: number };

/** Limits per endpoint. Generous enough for a shared office IP applying to a few roles. */
export const LIMITS = {
  /** Starting an upload is what leads to a paid Claude read. */
  "apply-upload": [
    { limit: 10, seconds: 600 },
    { limit: 40, seconds: 86_400 },
  ],
  "apply-parse": [{ limit: 15, seconds: 600 }],
  "apply-submit": [
    { limit: 10, seconds: 600 },
    { limit: 40, seconds: 86_400 },
  ],
  leads: [
    { limit: 5, seconds: 600 },
    { limit: 20, seconds: 86_400 },
  ],
} satisfies Record<string, Window[]>;

export type Bucket = keyof typeof LIMITS;

/**
 * The visitor's IP. On Vercel, x-forwarded-for is set by the platform (any
 * client-sent value is replaced), so its first entry is the real client.
 */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function ipKey(ip: string): string {
  const secret = process.env.SUPABASE_SECRET_KEY ?? "";
  return createHmac("sha256", secret).update(`rate-limit:${ip}`).digest("base64url");
}

/**
 * Counts this request against every window for the bucket. Returns a 429
 * response with Retry-After when any window is exceeded, or null to go ahead.
 */
export async function rateLimit(request: Request, bucket: Bucket): Promise<Response | null> {
  const key = ipKey(clientIp(request));
  let admin;
  try {
    admin = createAdminClient();
  } catch (err) {
    console.error("rate limit skipped", err);
    return null;
  }

  const results = await Promise.all(
    LIMITS[bucket].map((w) =>
      admin.rpc("rate_limit_hit", { p_bucket: bucket, p_key: key, p_limit: w.limit, p_window_seconds: w.seconds }),
    ),
  );

  let retryAfter = 0;
  for (const { data, error } of results) {
    if (error) {
      console.error("rate limit check failed", { bucket, code: error.code, message: error.message });
      continue;
    }
    if (typeof data === "number" && data > retryAfter) retryAfter = data;
  }
  if (retryAfter === 0) return null;

  const response = jsonError(429, tooManyMessage(retryAfter));
  response.headers.set("Retry-After", String(retryAfter));
  return response;
}

function tooManyMessage(seconds: number): string {
  if (seconds < 90) return "Too many attempts. Please wait a minute and try again.";
  if (seconds <= 7200) return `Too many attempts. Please try again in ${Math.ceil(seconds / 60)} minutes.`;
  return `Too many attempts from your network. Please try again in about ${Math.round(seconds / 3600)} hours.`;
}
