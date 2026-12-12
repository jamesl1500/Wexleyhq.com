import "server-only";
import { clientIp, rateLimit, type Bucket } from "./rate-limit";
import { requireHuman } from "./turnstile";

/**
 * The checks every public endpoint runs before doing any work: the rate limit
 * first (it's cheap and stops floods before they reach Cloudflare), then the
 * bot check for endpoints that cost money or create records.
 * Returns a response to send back, or null to go ahead.
 */
export async function guardPublicRequest(
  request: Request,
  bucket: Bucket,
  { human }: { human: boolean },
): Promise<Response | null> {
  const limited = await rateLimit(request, bucket);
  if (limited) return limited;
  if (!human) return null;
  return requireHuman(request, clientIp(request));
}
