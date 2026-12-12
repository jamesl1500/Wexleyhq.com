import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { portalDetail, portalSummary, type PortalDetail, type PortalSummary } from "./model";

/**
 * Reads for the candidate portal. Everything goes through the portal_* database
 * functions as the signed-in user: they match on the verified sign-in email and
 * return candidate-safe fields only, so there's no admin client here.
 */

export const getPortalApplications = cache(async (): Promise<PortalSummary[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_applications");
  if (error) throw new Error(`portal_applications failed: ${error.message}`);
  const parsed = portalSummary.array().safeParse(data ?? []);
  if (!parsed.success) throw new Error(`portal_applications returned an unexpected shape: ${parsed.error.message}`);
  return parsed.data;
});

/** When the candidate asked this application's company to delete their data, if they have. */
export async function getDeletionRequestedAt(applicationId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_deletion_requested_at", { p_application: applicationId });
  if (error) throw new Error(`portal_deletion_requested_at failed: ${error.message}`);
  return data;
}

export const getPortalApplication = cache(async (applicationId: string): Promise<PortalDetail | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("portal_application", { p_application: applicationId });
  if (error) {
    // A malformed id is just "not found" to the candidate.
    if (error.code === "22P02") return null;
    throw new Error(`portal_application failed: ${error.message}`);
  }
  if (!data) return null;
  const parsed = portalDetail.safeParse(data);
  if (!parsed.success) throw new Error(`portal_application returned an unexpected shape: ${parsed.error.message}`);
  return parsed.data;
});
