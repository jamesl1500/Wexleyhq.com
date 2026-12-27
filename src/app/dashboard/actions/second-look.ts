"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { actionContext } from "@/lib/dashboard/context";
import { sendSecondLookInvite } from "@/lib/email/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const inviteSchema = z.object({ jobId: z.uuid(), candidateId: z.uuid() });

/** Email a past finalist who opted in, inviting them to apply. Once per person per job. */
export async function inviteSecondLook(input: unknown): Promise<{ error?: string }> {
  const ctx = await actionContext("staff");
  if ("error" in ctx) return ctx;
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { error: "That isn't a valid invitation." };
  const { jobId, candidateId } = parsed.data;

  const supabase = await createClient();
  // Read first: once invited they still show, but this names the application the log entry belongs on.
  const { data: people, error: lookupError } = await supabase.rpc("second_look", { p_job: jobId });
  const person = people?.find((p) => p.candidate_id === candidateId);
  if (lookupError) {
    console.error("second_look failed", lookupError);
    return { error: "We couldn't send that. Please try again." };
  }
  if (!person) {
    refresh();
    return { error: "They're no longer available for this job. They may have applied or changed their mind." };
  }

  // The database checks the job, the caller and the candidate's consent again as it records it.
  const { data: isNew, error } = await supabase.rpc("invite_second_look", { p_job: jobId, p_candidate: candidateId });
  if (error) {
    if (error.code === "P0002") return { error: "They're no longer available for this job. Refresh and try again." };
    console.error("invite_second_look failed", error);
    return { error: "We couldn't send that. Please try again." };
  }
  if (!isNew) {
    refresh();
    return { error: "Someone on your team has already invited them." };
  }

  const job = await sendSecondLookInvite({ jobId, candidateId, applicationId: person.application_id, senderId: ctx.user.id });
  if (!job) {
    // Nothing went out, so let them try again.
    await createAdminClient().from("second_look_invites").delete().eq("job_id", jobId).eq("candidate_id", candidateId);
    return { error: "We couldn't send that. Please try again." };
  }
  const { error: logError } = await supabase.from("application_events").insert({
    org_id: ctx.org.orgId,
    application_id: person.application_id,
    actor_id: ctx.user.id,
    type: "candidate.second_look",
    payload: { job },
  });
  if (logError) console.error("log second look failed", logError);
  refresh();
  return {};
}
