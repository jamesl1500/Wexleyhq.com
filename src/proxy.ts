import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/redirects";
import { PORTAL_HOME, PORTAL_SIGN_IN, portalNext } from "@/lib/portal/paths";

/**
 * Refreshes the Supabase auth session on every matched request and keeps the
 * recruiter dashboard behind sign-in. Public careers pages (/jobs) and the
 * candidate apply API stay open.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // getClaims() validates the JWT; do not trust getSession() on the server.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);

  const { pathname, search } = request.nextUrl;
  const inPortal = pathname === PORTAL_HOME || pathname.startsWith(`${PORTAL_HOME}/`);

  // The candidate portal has its own sign-in page (a magic link, no password).
  if (inPortal) {
    if (pathname === PORTAL_SIGN_IN) {
      if (!isSignedIn) return response;
      const next = portalNext(request.nextUrl.searchParams.get("next"));
      return withCookies(NextResponse.redirect(new URL(next, request.nextUrl.origin)), response);
    }
    if (!isSignedIn) {
      const url = request.nextUrl.clone();
      url.pathname = PORTAL_SIGN_IN;
      url.search = "";
      url.searchParams.set("next", pathname + search);
      return withCookies(NextResponse.redirect(url), response);
    }
    return response;
  }

  // Signed-out visitors can't reach the app; send them to sign in and back.
  if (!isSignedIn && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(url), response);
  }

  // Signed-in users don't need the sign-in or sign-up pages. The dashboard
  // forwards anyone without a workspace on to onboarding.
  if (isSignedIn && GUEST_ONLY.includes(pathname)) {
    const next = safeNext(request.nextUrl.searchParams.get("next"));
    return withCookies(NextResponse.redirect(new URL(next, request.nextUrl.origin)), response);
  }

  return response;
}

const PROTECTED = ["/dashboard", "/onboarding"];
const GUEST_ONLY = ["/login", "/signup", "/forgot-password"];

/** Carry any refreshed session cookies over to a redirect response. */
function withCookies(redirect: NextResponse, from: NextResponse) {
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: [
    // Skip static assets, images, SEO files, the public apply and lead APIs, and the Stripe webhook.
    "/((?!_next/static|_next/image|favicon.ico|api/apply|api/leads|api/stripe/webhook|api/cron|robots.txt|sitemap.xml|opengraph-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
