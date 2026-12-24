import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getMemberships, type Membership } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The signed-in visitor's membership in the company whose careers page they're
 * on, or null for candidates and anyone signed out. Never throws: a careers page
 * must render for everyone even if the session lookup fails.
 */
export async function getTeamMembership(orgSlug: string): Promise<Membership | null> {
  try {
    const memberships = await getMemberships();
    return memberships.find((m) => m.orgSlug === orgSlug) ?? null;
  } catch (error) {
    // Next.js stops a prerender by throwing from cookies(); that has to reach it.
    unstable_rethrow(error);
    console.error("careers team lookup failed", error);
    return null;
  }
}

/**
 * Whether an application to this company would come from its own hiring team:
 * the signed-in user is a member, or the email on the application belongs to one.
 * Fails open (returns false) if the check itself errors, so a database hiccup
 * never blocks a real candidate.
 */
export async function isTeamApplicant(org: { id: string }, email: string): Promise<boolean> {
  try {
    const memberships = await getMemberships();
    if (memberships.some((m) => m.orgId === org.id)) return true;
  } catch (error) {
    console.error("apply team lookup failed", error);
  }

  const { data, error } = await createAdminClient().rpc("is_org_member_email", { p_org: org.id, p_email: email });
  if (error) {
    console.error("is_org_member_email failed", error);
    return false;
  }
  return data === true;
}
