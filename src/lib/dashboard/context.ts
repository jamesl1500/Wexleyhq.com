import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getMemberships, requireUser, type CurrentUser, type Membership } from "@/lib/auth/session";
import { PORTAL_HOME } from "@/lib/portal/paths";
import { canManageJobs, isAdmin, isStaff, type Role } from "./permissions";

/** Which workspace the dashboard shows, for people in more than one. */
export const ACTIVE_ORG_COOKIE = "wexley_org";

export type DashboardContext = {
  user: CurrentUser;
  org: Membership;
  memberships: Membership[];
};

/**
 * The signed-in user and their active workspace. The cookie only selects among
 * workspaces the user already belongs to, so a forged value just falls back to
 * the first membership. Deduplicated per request.
 */
export const getDashboardContext = cache(async (returnTo = "/dashboard"): Promise<DashboardContext> => {
  const user = await requireUser(returnTo);
  const memberships = await getMemberships();
  // Candidates have no workspace, and asking them to create one makes no sense.
  if (memberships.length === 0) redirect(user.isCandidate ? PORTAL_HOME : "/onboarding");

  const wanted = (await cookies()).get(ACTIVE_ORG_COOKIE)?.value;
  const org = memberships.find((m) => m.orgId === wanted) ?? memberships[0];
  return { user, org, memberships };
});

type Requirement = "member" | "staff" | "jobs" | "admin";

const CHECKS: Record<Requirement, (role: Role) => boolean> = {
  member: () => true,
  staff: isStaff,
  jobs: canManageJobs,
  admin: isAdmin,
};

/**
 * Page guard. Pages a role can't use 404 rather than 403, so they don't confirm
 * what exists. RLS enforces the same rules on every query regardless.
 */
export async function requireRole(requirement: Requirement, returnTo?: string): Promise<DashboardContext> {
  const ctx = await getDashboardContext(returnTo);
  if (!CHECKS[requirement](ctx.org.role)) notFound();
  return ctx;
}

/** Same check for Server Functions, which return an error instead of rendering a 404. */
export async function actionContext(requirement: Requirement): Promise<DashboardContext | { error: string }> {
  const ctx = await getDashboardContext();
  if (!CHECKS[requirement](ctx.org.role)) return { error: "You don't have permission to do that." };
  return ctx;
}
