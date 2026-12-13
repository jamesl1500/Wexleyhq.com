/**
 * Google Analytics 4.
 *
 * The tag's "enhanced measurement" (page changes, clicks, forms, site search) is
 * set up in Google's dashboard and reports the page address and title as they
 * are. So the tag only runs on pages listed in `isTrackedPath`, and stops for
 * the rest of the visit once an address carries a secret or something a person
 * typed. Never pass names, emails or other personal details as event params.
 */

/** Set in next.config.ts: the live ID in production, empty (off) everywhere else. */
const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";

const UUID = "[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}";

const TRACKED = [
  /^\/$/,
  /^\/(about|demo|guides|pricing|privacy|product|responsible-ai|security|solutions|terms)(\/|$)/,
  /^\/jobs\//,
  /^\/(login|signup|forgot-password)$/,
  /^\/onboarding\/(workspace|team)$/,
  // The few app pages where a conversion happens. None shows a candidate's record.
  /^\/dashboard\/(team|settings\/billing)$/,
  new RegExp(`^/dashboard/jobs/(new|${UUID})$`),
];

/** Query keys whose values are safe to send to Google. */
const SAFE_QUERY = /^(utm_[a-z]+|gclid|plan|checkout|error|next|_rsc)$/;

export function isTrackedPath(pathname: string): boolean {
  return TRACKED.some((pattern) => pattern.test(pathname));
}

/** Invite and sign-in links, and addresses with search text, emails or tokens in them. */
export function isSensitiveUrl(url: URL): boolean {
  if (/^\/(invite|auth|reset-password)(\/|$)/.test(url.pathname)) return true;
  for (const [key, value] of url.searchParams) {
    if (!SAFE_QUERY.test(key)) return true;
    // ?next= is fine as a plain page path, not as an invite link.
    if (key === "next" && (!/^\/[a-z/-]*$/.test(value) || value.startsWith("/invite"))) return true;
  }
  return false;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let watching = false;
let loaded = false;
/** Once true it stays true: a later page view would report that address as its referrer. */
let tainted = false;

function setDisabled(disabled: boolean) {
  (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = disabled;
}

function check(href: string | URL): boolean {
  const url = new URL(href, window.location.href);
  tainted ||= isSensitiveUrl(url);
  const allowed = !tainted && isTrackedPath(url.pathname);
  setDisabled(!allowed);
  return allowed;
}

/** Switch the tag on or off before the address changes, so Google's own history listener sees the new state. */
function watchHistory() {
  if (watching) return;
  watching = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function (this: History, data: unknown, unused: string, url?: string | URL | null) {
      if (url) sync(url);
      return original.call(this, data, unused, url);
    };
  }
  window.addEventListener("popstate", () => sync(window.location.href), true);
}

function load() {
  if (loaded) return;
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    // gtag.js reads the arguments object itself, not an array.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };

  let referrer: string | undefined;
  if (document.referrer) {
    const from = new URL(document.referrer);
    if (from.origin === window.location.origin && isSensitiveUrl(from)) referrer = from.origin;
  }

  window.gtag("js", new Date());
  window.gtag("config", GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    ...(referrer ? { page_referrer: referrer } : {}),
  });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
}

/** Apply the rules to an address, loading the tag the first time one is allowed. */
function sync(href: string | URL): boolean {
  const allowed = check(href);
  if (allowed) load();
  return allowed;
}

export function startAnalytics() {
  if (!GA_ID || typeof window === "undefined") return;
  watchHistory();
  sync(window.location.href);
}

export type AnalyticsEvent =
  | "cta_click"
  | "contact_click"
  | "generate_lead"
  | "sign_up"
  | "workspace_created"
  | "team_invited"
  | "job_published"
  | "begin_checkout"
  | "checkout_complete"
  | "apply_start"
  | "resume_upload"
  | "application_submit";

/** Record an event. Does nothing where analytics is off. */
export function track(event: AnalyticsEvent, params: Record<string, string | number | undefined> = {}) {
  if (!GA_ID || typeof window === "undefined") return;
  watchHistory();
  // Pinned now: the tag sends later, when the visitor may be on another page.
  if (sync(window.location.href)) window.gtag!("event", event, { page_location: window.location.href, ...params });
}
