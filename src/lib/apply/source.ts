/**
 * Where an applicant came from. Companies share careers links with ?source=linkedin
 * (or a campaign's utm_source); the value is kept for the visit, per company, so it
 * survives browsing from the careers page to a job, and is sent with the application.
 */

export const DEFAULT_SOURCE = "careers_page";

const LABELS: Record<string, string> = {
  careers_page: "Careers page",
  linkedin: "LinkedIn",
  referral: "Referral",
  indeed: "Indeed",
  glassdoor: "Glassdoor",
  second_look: "Second look",
  unknown: "Unknown",
};

/** "LinkedIn Ads" -> "linkedin_ads". Null when nothing usable is left. */
export function normalizeSource(value: string | null | undefined): string | null {
  const v = (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .slice(0, 40)
    .replace(/^_+|_+$/g, "");
  return v || null;
}

/** How staff see a source: "linkedin" -> "LinkedIn", "spring_fair" -> "Spring fair". */
export function sourceLabel(source: string): string {
  if (Object.hasOwn(LABELS, source)) return LABELS[source];
  const words = source.replace(/_/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : LABELS.unknown;
}

const key = (orgSlug: string) => `wexley:source:${orgSlug}`;

/** Remember the source in this page's address, if it has one. */
export function captureSource(orgSlug: string): void {
  try {
    const params = new URLSearchParams(window.location.search);
    const source = normalizeSource(params.get("source")) ?? normalizeSource(params.get("utm_source"));
    if (source) sessionStorage.setItem(key(orgSlug), source);
  } catch {
    // Storage can be blocked. The application still goes through, without a source.
  }
}

export function readSource(orgSlug: string): string | undefined {
  try {
    return normalizeSource(sessionStorage.getItem(key(orgSlug))) ?? undefined;
  } catch {
    return undefined;
  }
}
