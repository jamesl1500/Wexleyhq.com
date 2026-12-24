import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/lib/supabase/database.types";
import { emailConfigured, fromAddress, sendViaResend } from "./resend";
import type { RenderedEmail } from "./templates";

/**
 * Durable email delivery. queueEmails() stores rendered emails in
 * public.email_outbox and schedules an immediate send after the response; the
 * cron route (/api/cron/email) picks up anything that didn't go out. Sending is
 * never on the request path, and a failed send never fails the user's action.
 */

type OutboxRow = Database["public"]["Tables"]["email_outbox"]["Row"];

export type Attachment = { filename: string; content: string; contentType: string };

export type EmailToQueue = {
  orgId: string | null;
  /** Template name, for logs and Resend tags: letters, digits, underscores, dashes. */
  template: string;
  to: string;
  email: RenderedEmail;
  /** Shown as the sender's name, e.g. "Acme via Wexley". */
  fromName?: string | null;
  replyTo?: string | null;
  attachments?: Attachment[];
  /** Unique per logical email: the same key is only ever queued and sent once. */
  idempotencyKey: string;
  /** Hold it until then (the scheduled job sends it). Default: now. */
  sendAfter?: Date;
  /** The application it's about: lets a rejection be cancelled, and a reply be counted once it's sent. */
  applicationId?: string;
};

export const MAX_ATTEMPTS = 6;
/** Minutes to wait before attempt n + 1. */
const BACKOFF_MINUTES = [1, 5, 15, 60, 240];

export function retryDelayMinutes(attempts: number): number {
  return BACKOFF_MINUTES[Math.min(Math.max(attempts, 1), BACKOFF_MINUTES.length) - 1];
}

/** Store emails and send them once the response has gone out. Returns the new row ids. */
export async function queueEmails(emails: EmailToQueue[]): Promise<string[]> {
  const rows = emails
    .filter((e) => e.to.includes("@"))
    .map((e) => ({
      org_id: e.orgId,
      template: e.template,
      to_email: e.to.trim().toLowerCase(),
      from_name: e.fromName ?? null,
      reply_to: e.replyTo ?? null,
      subject: e.email.subject,
      html: e.email.html,
      text: e.email.text,
      attachments: (e.attachments ?? []) as unknown as Json,
      idempotency_key: e.idempotencyKey,
      send_after: (e.sendAfter ?? new Date()).toISOString(),
      application_id: e.applicationId ?? null,
    }));
  if (!rows.length) return [];

  const { data, error } = await createAdminClient()
    .from("email_outbox")
    .upsert(rows, { onConflict: "idempotency_key", ignoreDuplicates: true })
    .select("id, send_after");
  if (error) {
    console.error("email queue failed", error);
    return [];
  }

  const ids = (data ?? []).map((r) => r.id);
  // Only what's due now goes straight out; held emails wait for the scheduled job.
  const dueNow = (data ?? []).filter((r) => new Date(r.send_after).getTime() <= Date.now() + 1000).map((r) => r.id);
  if (dueNow.length) {
    after(async () => {
      await deliverDue({ ids: dueNow }).catch((err) => console.error("email send failed", err));
    });
  }
  return ids;
}

export type DeliveryReport = { sent: number; retrying: number; failed: number };

/** Send due emails: the given ids (immediate send) or anything due (cron). */
export async function deliverDue({ ids, limit = 25 }: { ids?: string[]; limit?: number } = {}): Promise<DeliveryReport> {
  const report: DeliveryReport = { sent: 0, retrying: 0, failed: 0 };
  if (!emailConfigured()) {
    // Leave rows pending (no attempt used) so they go out once the key is set.
    console.warn("RESEND_API_KEY is not set; emails stay queued");
    return report;
  }

  const admin = createAdminClient();
  const { data: claimed, error } = await admin.rpc("claim_email_batch", { p_limit: limit, p_ids: ids ?? null });
  if (error) {
    console.error("claim_email_batch failed", error);
    return report;
  }

  for (const row of (claimed ?? []) as OutboxRow[]) {
    const result = await sendViaResend({
      from: fromAddress(row.from_name),
      to: row.to_email,
      replyTo: row.reply_to,
      subject: row.subject,
      html: row.html,
      text: row.text,
      attachments: ((row.attachments as Attachment[] | null) ?? []).map((a) => ({
        filename: a.filename,
        content: a.content,
        content_type: a.contentType,
      })),
      idempotencyKey: row.idempotency_key,
      tags: [{ name: "template", value: row.template.replace(/[^a-zA-Z0-9_-]/g, "_") }],
    });

    if (result.ok) {
      report.sent++;
      await admin
        .from("email_outbox")
        .update({ status: "sent", provider_id: result.id, sent_at: new Date().toISOString(), locked_at: null, last_error: null })
        .eq("id", row.id);
      continue;
    }

    const giveUp = !result.retry || row.attempts >= MAX_ATTEMPTS;
    if (giveUp) report.failed++;
    else report.retrying++;
    console.error(`email ${row.id} (${row.template}) ${giveUp ? "failed" : "will retry"}: ${result.error}`);
    await admin
      .from("email_outbox")
      .update({
        status: giveUp ? "failed" : "pending",
        last_error: result.error.slice(0, 1000),
        locked_at: null,
        send_after: new Date(Date.now() + retryDelayMinutes(row.attempts) * 60_000).toISOString(),
      })
      .eq("id", row.id);
  }
  return report;
}

/**
 * Clear old bodies, which hold candidate details we don't need to keep. The row
 * itself stays a year: its idempotency key records that the email was sent
 * (a cancelled interview only emails a candidate who was told about it).
 */
export async function purgeOldEmails(): Promise<void> {
  const admin = createAdminClient();
  const day = 24 * 60 * 60 * 1000;
  const before = (days: number) => new Date(Date.now() - days * day).toISOString();
  const [cleared, deleted] = await Promise.all([
    admin
      .from("email_outbox")
      .update({ html: "", text: "", attachments: [] })
      .in("status", ["sent", "failed"])
      .lt("created_at", before(30))
      .neq("html", ""),
    admin.from("email_outbox").delete().lt("created_at", before(365)),
  ]);
  if (cleared.error || deleted.error) console.error("email purge failed", cleared.error ?? deleted.error);
}
