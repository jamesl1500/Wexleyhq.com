import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/redirects";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * Landing point for every auth email link (confirm sign-up, magic link,
 * password recovery) and OAuth/PKCE redirects. Supports both:
 *  - ?token_hash=…&type=…  (email templates pointing at /auth/confirm)
 *  - ?code=…               (default PKCE redirect from Supabase)
 * On success the session cookie is set and the user continues to ?next=.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");
  const defaultNext = type === "recovery" ? "/reset-password" : "/dashboard";
  const next = safeNext(url.searchParams.get("next"), defaultNext);

  const supabase = await createClient();
  let failed = true;

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    failed = Boolean(error);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    failed = Boolean(error);
  }

  if (failed) {
    // Candidates came from the portal's sign-in page; send them back there.
    const fromPortal = next === "/candidate" || next.startsWith("/candidate/");
    const errorUrl = new URL(fromPortal ? "/candidate/sign-in" : "/login", url.origin);
    errorUrl.searchParams.set("error", "link_invalid");
    return NextResponse.redirect(errorUrl);
  }

  return NextResponse.redirect(new URL(next, url.origin));
}
