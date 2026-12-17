import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { jsonError, readJson } from "@/lib/apply/http";
import { guardPublicRequest } from "@/lib/security/guard";
import { notifyNewLead } from "@/lib/email/notify";
import { leadRequest } from "@/lib/marketing/leads";

/**
 * Captures demo requests and early-access sign-ups from the marketing site,
 * with the UTM and referrer attribution the browser collected on landing.
 *
 * Rate-limited and bot-checked.
 * Demo requests are emailed to sales through the outbox.
 */
export async function POST(request: Request) {
  const blocked = await guardPublicRequest(request, "leads", { human: true });
  if (blocked) return blocked;

  const body = await readJson(request, leadRequest);
  if ("response" in body) return body.response;
  const lead = body.data;

  // Bots fill every field; pretend it worked so they don't retry.
  if (lead.website) return NextResponse.json({ ok: true });

  const { data: saved, error } = await createAdminClient()
    .from("marketing_leads")
    .insert({
      kind: lead.kind,
      email: lead.email.toLowerCase(),
      full_name: lead.fullName,
      company: lead.company,
      job_title: lead.jobTitle,
      company_size: lead.companySize,
      hiring_volume: lead.hiringVolume,
      current_ats: lead.currentAts,
      plan: lead.plan,
      message: lead.message,
      utm_source: lead.utm?.source ?? null,
      utm_medium: lead.utm?.medium ?? null,
      utm_campaign: lead.utm?.campaign ?? null,
      utm_term: lead.utm?.term ?? null,
      utm_content: lead.utm?.content ?? null,
      referrer: lead.referrer,
      landing_path: lead.landingPath,
      source_path: lead.sourcePath,
    })
    .select("id")
    .single();

  if (error || !saved) {
    console.error("lead insert failed", error);
    return jsonError(500, "We couldn't save your details. Please try again or email us.");
  }

  if (lead.kind === "demo") {
    await notifyNewLead({
      id: saved.id,
      fullName: lead.fullName,
      email: lead.email.toLowerCase(),
      company: lead.company,
      jobTitle: lead.jobTitle,
      companySize: lead.companySize,
      hiringVolume: lead.hiringVolume,
      currentAts: lead.currentAts,
      plan: lead.plan,
      message: lead.message,
      utm: lead.utm ?? null,
      referrer: lead.referrer,
    });
  }

  return NextResponse.json({ ok: true });
}
