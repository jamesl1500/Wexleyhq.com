import { safeNext } from "@/lib/auth/redirects";

export const PORTAL_HOME = "/candidate";
export const PORTAL_SIGN_IN = "/candidate/sign-in";

/** A safe place to land after signing in to the portal: somewhere inside it. */
export function portalNext(value: unknown): string {
  const next = safeNext(value, PORTAL_HOME);
  const path = next.split(/[?#]/)[0];
  const inside = path === PORTAL_HOME || path.startsWith(`${PORTAL_HOME}/`);
  return inside && path !== PORTAL_SIGN_IN ? next : PORTAL_HOME;
}

export const portalApplicationPath = (id: string) => `${PORTAL_HOME}/applications/${id}`;
