import "server-only";
import { headers } from "next/headers";
import { after } from "next/server";
import { sendInviteEmails } from "@/lib/email/notify";
import { planFeatureMessage, planLimitMessage } from "@/lib/billing/plans";
import { site } from "@/lib/marketing/site";
import { createClient } from "@/lib/supabase/server";
import type { InviteRole } from "./onboarding";

/**
 * Origin for links we show in the app: the request's Origin (Server Functions),
 * else Host with the forwarded protocol (page renders), else the configured site URL.
 */
export async function appOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("host");
  if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
    const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
    return `${proto === "http" ? "http" : "https"}://${host}`;
  }
  return site.url;
}

export type CreatedInvite = { email: string; role: InviteRole; url: string };

/**
 * Create invitations as the signed-in admin (RLS checks they may) and return the
 * links to share. Any open invite for the same email is replaced, so the newest
 * role and link win, all in one transaction. Emails must already be validated and lowercased.
 */
export async function createInvites(
  orgId: string,
  inviterId: string,
  rows: { email: string; role: InviteRole }[],
): Promise<{ invites: CreatedInvite[] } | { error: string }> {
  const supabase = await createClient();
  // One transaction: old open invites for these emails are only removed if the
  // new ones are created. RLS still checks the caller is an admin.
  const { data, error } = await supabase.rpc("replace_invitations", { p_org: orgId, p_invites: rows });
  if (error || !data) {
    const limit = planFeatureMessage(error) ?? planLimitMessage(error, "seats");
    if (limit) return { error: limit };
    if (error?.code === "23505" && error.hint === "member") {
      return { error: `${error.details || "One of those people"} is already in this workspace.` };
    }
    console.error("invite insert failed", error);
    return { error: "We couldn't create those invitations. Please try again." };
  }

  const origin = await appOrigin();
  const invites = data.map((i) => ({ email: i.email, role: i.role as InviteRole, url: `${origin}/invite/${i.token}` }));
  // Each invitee gets an email; the links are also shown in the app to share directly.
  after(() => sendInviteEmails(orgId, inviterId, invites));
  return { invites };
}
