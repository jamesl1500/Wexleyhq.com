/**
 * What each workspace role can do in the dashboard. Mirrors the RLS policies in
 * supabase/migrations so the UI only offers actions the database will allow;
 * the database stays the source of truth.
 */
export type Role = "owner" | "admin" | "recruiter" | "hiring_manager" | "interviewer";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
  interviewer: "Interviewer",
};

/** Roles an admin can hand out. Ownership is never assigned through the dashboard. */
export const ASSIGNABLE_ROLES = ["admin", "recruiter", "hiring_manager", "interviewer"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Sees every job, candidate and application in the workspace. */
export function isStaff(role: Role): boolean {
  return role !== "interviewer";
}

/** Creates, edits, publishes and closes jobs. */
export function canManageJobs(role: Role): boolean {
  return role === "owner" || role === "admin" || role === "recruiter";
}

/** Moves candidates between stages and rejects them. */
export function canMoveCandidates(role: Role): boolean {
  return isStaff(role);
}

/** Invites, removes and changes the roles of teammates; edits workspace settings. */
export function isAdmin(role: Role): boolean {
  return role === "owner" || role === "admin";
}

/**
 * Whether `actor` may change `target`'s role or remove them. Nobody edits the
 * owner, and people don't edit themselves (so an admin can't lock themselves out).
 */
export function canEditMember(actor: { id: string; role: Role }, target: { id: string; role: Role }): boolean {
  return isAdmin(actor.role) && target.role !== "owner" && actor.id !== target.id;
}
