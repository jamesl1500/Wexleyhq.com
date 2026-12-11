import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { OrgRole } from "./session";

export type InvitationPreview = {
  email: string;
  role: OrgRole;
  orgName: string;
  inviterName: string | null;
  status: "open" | "expired" | "accepted";
};

/**
 * Look up an invitation by its secret token for the public /invite page.
 * The token is the credential, so this uses the admin client and returns only
 * what the invite page needs to show.
 */
export async function getInvitation(token: string): Promise<InvitationPreview | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const admin = createAdminClient();
  const { data } = await admin
    .from("org_invitations")
    .select("email, role, expires_at, accepted_at, invited_by, organizations!inner(name)")
    .eq("token", token)
    .maybeSingle();
  if (!data) return null;

  let inviterName: string | null = null;
  if (data.invited_by) {
    const { data: profile } = await admin.from("profiles").select("full_name").eq("id", data.invited_by).maybeSingle();
    inviterName = profile?.full_name ?? null;
  }

  return {
    email: data.email,
    role: data.role,
    orgName: data.organizations.name,
    inviterName,
    status: data.accepted_at ? "accepted" : new Date(data.expires_at) < new Date() ? "expired" : "open",
  };
}
