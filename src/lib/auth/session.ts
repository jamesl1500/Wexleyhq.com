import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type OrgRole = Database["public"]["Enums"]["org_role"];

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string | null;
  hiringRole: string | null;
  /** Signed up through the candidate portal. Only decides which pages to show: people can edit their own metadata. */
  isCandidate: boolean;
};

export type Membership = {
  orgId: string;
  orgName: string;
  orgSlug: string;
  role: OrgRole;
};

/**
 * Data access layer for the signed-in user. getClaims() verifies the JWT, so
 * this is safe to authorize with (never trust getSession() on the server).
 * Deduplicated per request with React cache().
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", claims.sub).maybeSingle();
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : "",
    fullName: profile?.full_name ?? (typeof meta.full_name === "string" ? meta.full_name : null),
    hiringRole: typeof meta.hiring_role === "string" ? meta.hiring_role : null,
    isCandidate: meta.account_type === "candidate",
  };
});

/** The signed-in user, or a redirect to sign-in that returns here afterwards. */
export async function requireUser(returnTo: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}

/** Organizations the user belongs to, oldest membership first. */
export const getMemberships = cache(async (): Promise<Membership[]> => {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  // RLS lets members see everyone in their orgs, so filter to this user's rows.
  const { data, error } = await supabase
    .from("org_members")
    .select("role, created_at, organizations!inner(id, name, slug)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((m) => ({
    orgId: m.organizations.id,
    orgName: m.organizations.name,
    orgSlug: m.organizations.slug,
    role: m.role,
  }));
});
