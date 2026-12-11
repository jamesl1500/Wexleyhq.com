import { buildIcs } from "@/lib/email/ics";
import { fromAddress } from "@/lib/email/resend";
import { getPortalApplication } from "@/lib/portal/queries";

/**
 * Download an interview as a calendar file. Same UID as the emailed invite, so
 * a calendar that already has the event updates it instead of adding a copy.
 */
export async function GET(_request: Request, { params }: RouteContext<"/candidate/applications/[id]/calendar/[interview]">) {
  const { id, interview } = await params;
  const app = await getPortalApplication(id);
  const iv = app?.interviews.find((i) => i.id === interview);
  if (!app || !iv) return new Response("Not found", { status: 404 });

  const organizerEmail = /<([^>]+)>/.exec(fromAddress())?.[1] ?? fromAddress();
  const ics = buildIcs({
    uid: `interview-${iv.id}@wexleyhq.com`,
    start: new Date(iv.scheduled_at),
    durationMinutes: iv.duration_minutes,
    title: `${iv.title} with ${app.org.name}`,
    description: [`${iv.title} for ${app.job.title} at ${app.org.name}.`, iv.meeting_url ? `Join: ${iv.meeting_url}` : null]
      .filter(Boolean)
      .join("\n"),
    location: iv.meeting_url,
    url: iv.meeting_url,
    organizer: { name: app.org.name, email: organizerEmail },
    attendees: [],
    method: "PUBLISH",
    sequence: 0,
  });

  const name = iv.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "interview";
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
