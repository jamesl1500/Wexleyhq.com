import "server-only";

/**
 * Minimal Resend client over fetch (https://resend.com/docs/api-reference/emails/send-email).
 * The Idempotency-Key makes a retried send safe: Resend returns the original
 * email instead of sending it twice.
 */

export type OutgoingEmail = {
  from: string;
  to: string;
  replyTo?: string | null;
  subject: string;
  html: string;
  text: string;
  attachments?: { filename: string; content: string; content_type?: string }[];
  idempotencyKey: string;
  tags?: { name: string; value: string }[];
};

export type SendResult =
  | { ok: true; id: string }
  /** retry: worth trying again later (rate limit, outage); otherwise the request itself is bad. */
  | { ok: false; error: string; retry: boolean };

const DEFAULT_FROM = "Wexley <notifications@wexleyhq.com>";

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

/** The From address, with an optional display name ("Acme via Wexley"). */
export function fromAddress(displayName?: string | null): string {
  const configured = process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;
  if (!displayName) return configured;
  const address = /<([^>]+)>/.exec(configured)?.[1] ?? configured;
  // Display names can't carry quotes, angle brackets or line breaks.
  const name = displayName.replace(/["<>\r\n\\]/g, "").trim().slice(0, 80);
  return name ? `"${name}" <${address}>` : configured;
}

export async function sendViaResend(email: OutgoingEmail): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY is not set", retry: true };

  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": email.idempotencyKey,
      },
      body: JSON.stringify({
        from: email.from,
        to: [email.to],
        reply_to: email.replyTo || undefined,
        subject: email.subject,
        html: email.html,
        text: email.text,
        attachments: email.attachments?.length ? email.attachments : undefined,
        tags: email.tags,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    return { ok: false, error: `Network error: ${err instanceof Error ? err.message : String(err)}`, retry: true };
  }

  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
  if (res.ok && body.id) return { ok: true, id: body.id };

  const error = `${res.status} ${body.name ?? ""} ${body.message ?? ""}`.trim();
  // 429 and 5xx are temporary. 409 is a concurrent request with the same key still in flight.
  const retry = res.status === 429 || res.status === 409 || res.status >= 500;
  return { ok: false, error, retry };
}
