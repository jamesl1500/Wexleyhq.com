/** Shared between onboarding forms (client) and actions (server). */

export const HIRING_ROLES = [
  { value: "founder", label: "Founder or executive" },
  { value: "recruiter", label: "Recruiter or talent partner" },
  { value: "hiring_manager", label: "Hiring manager" },
  { value: "people_ops", label: "People or HR" },
  { value: "other", label: "Something else" },
] as const;

export const HIRING_PLANS = ["1–5 hires", "6–20 hires", "21–100 hires", "100+ hires", "Not sure yet"] as const;

export const INVITE_ROLES = [
  { value: "admin", label: "Admin", description: "Full access, including settings and billing" },
  { value: "recruiter", label: "Recruiter", description: "Manage jobs and every candidate" },
  { value: "hiring_manager", label: "Hiring manager", description: "See and review candidates" },
  { value: "interviewer", label: "Interviewer", description: "Only candidates they interview" },
] as const;

export type InviteRole = (typeof INVITE_ROLES)[number]["value"];

const RESERVED_SLUGS = new Set([
  "admin", "api", "app", "auth", "blog", "careers", "dashboard", "demo", "docs", "help", "invite", "jobs",
  "login", "logout", "new", "onboarding", "pricing", "settings", "signup", "status", "support", "wexley", "www",
]);

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** "Harbor Labs, Inc." -> "harbor-labs-inc" */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

export function slugProblem(slug: string): string | null {
  if (slug.length < 2) return "Use at least 2 characters.";
  if (!SLUG_PATTERN.test(slug)) return "Use lowercase letters, numbers and hyphens. It can't start or end with a hyphen.";
  if (isReservedSlug(slug)) return "That address is reserved. Try another.";
  return null;
}
