import "server-only";
import { jsonError } from "@/lib/apply/http";
import { TURNSTILE_HEADER } from "./turnstile-shared";

/**
 * Cloudflare Turnstile: a bot check that's invisible for most people.
 *
 * The browser sends the widget's token in the x-turnstile-token header. Each
 * token can be verified once, so the client fetches a fresh one per request.
 * Verification is on when TURNSTILE_SECRET_KEY is set (with
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY for the widget). Without it, requests pass
 * and a warning is logged once, so local development needs no keys.
 */

export { TURNSTILE_HEADER };
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

let warned = false;

export function turnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY);
}

/** True when the token is valid. Network failures count as invalid: the client can retry. */
export async function verifyTurnstile(token: string | null, ip: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    if (!warned) {
      warned = true;
      console.warn("TURNSTILE_SECRET_KEY isn't set: public forms aren't checked for bots.");
    }
    return true;
  }
  if (!token || token.length > 2048) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (err) {
    console.error("turnstile verify failed", err);
    return false;
  }
}

/** A 403 response when the request's token doesn't verify, or null to go ahead. */
export async function requireHuman(request: Request, ip: string): Promise<Response | null> {
  if (await verifyTurnstile(request.headers.get(TURNSTILE_HEADER), ip)) return null;
  return jsonError(403, "We couldn't confirm you're not a bot. Please try again.", { turnstile: true });
}
