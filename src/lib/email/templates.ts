import { INVITE_ROLES, type InviteRole } from "@/lib/auth/onboarding";
import { isTimeZone } from "@/lib/time-zone";
import { button, details, divider, esc, heading, layout, para, safeHref, steps } from "./html";

/**
 * Every transactional email Wexley sends. Each template is a pure function of its
 * data, returning the subject, HTML and plain-text bodies, so templates can be
 * unit-tested and previewed (/dev/emails) without sending anything.
 */

export type RenderedEmail = { subject: string; html: string; text: string };

/** Subjects are single-line; strip anything that could break the header. */
function subject(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim().slice(0, 200);
}

function plain(lines: (string | null | false | undefined)[]): string {
  return lines.filter((l): l is string => typeof l === "string").join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first ? first : null;
}

/** "Tuesday, December 15, 2026 at 2:00 PM EST" in the given IANA time zone. */
export function formatWhen(at: Date, timeZone: string): string {
  const zone = isTimeZone(timeZone) ? timeZone : "UTC";
  const date = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(at);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(at);
  return `${date} at ${time}`;
}


function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h} hour${h === 1 ? "" : "s"}${m ? ` ${m} minutes` : ""}`;
}

function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

export type ApplicationReceivedData = {
  candidateName: string;
  orgName: string;
  jobTitle: string;
  accent?: string;
  careersUrl: string;
};

export function applicationReceived(d: ApplicationReceivedData): RenderedEmail {
  const name = firstName(d.candidateName);
  const greeting = name ? `Hi ${name},` : "Hi,";
  return {
    subject: subject(`We received your application for ${d.jobTitle}`),
    html: layout({
      preheader: `Thanks for applying to ${d.orgName}. Here's what happens next.`,
      brand: d.orgName,
      accent: d.accent,
      footer: `You're getting this because you applied for a role at ${d.orgName}.`,
      body: [
        heading("Application received"),
        para(esc(greeting)),
        para(`Thanks for applying for <strong>${esc(d.jobTitle)}</strong> at ${esc(d.orgName)}. Your application is with the hiring team now.`),
        steps([
          ["The team reviews it", `The hiring team at ${d.orgName} will read your application.`],
          ["You'll hear back by email", "Any updates about this role will come to this address."],
          ["Next steps", "If it's a fit, they'll reach out to set up a conversation."],
        ]),
        divider(),
        para(`While you wait, <a href="${safeHref(d.careersUrl)}" style="color:inherit">see other open roles at ${esc(d.orgName)}</a>.`, { muted: true, small: true }),
      ].join(""),
    }),
    text: plain([
      greeting,
      "",
      `Thanks for applying for ${d.jobTitle} at ${d.orgName}. Your application is with the hiring team now.`,
      "",
      "What happens next:",
      `1. The hiring team at ${d.orgName} will read your application.`,
      "2. Any updates about this role will come to this address.",
      "3. If it's a fit, they'll reach out to set up a conversation.",
      "",
      `Other open roles: ${d.careersUrl}`,
    ]),
  };
}

export type InterviewEmailData = {
  audience: "candidate" | "interviewer";
  recipientName: string | null;
  candidateName: string;
  orgName: string;
  jobTitle: string;
  interviewTitle: string;
  start: Date;
  durationMinutes: number;
  timeZone: string;
  meetingUrl: string | null;
  interviewerNames: string[];
  accent?: string;
  /** Interviewers only: the candidate's page in the dashboard. */
  applicationUrl?: string;
};

function interviewRows(d: InterviewEmailData, when: string): [string, string][] {
  const rows: [string, string][] = [
    ["When", esc(when)],
    ["Length", esc(duration(d.durationMinutes))],
  ];
  if (d.audience === "interviewer") rows.unshift(["Candidate", `${esc(d.candidateName)}<br><span style="color:#57534e">${esc(d.jobTitle)}</span>`]);
  else rows.unshift(["Role", esc(d.jobTitle)]);
  if (d.interviewerNames.length) rows.push([d.audience === "candidate" ? "With" : "Panel", esc(list(d.interviewerNames))]);
  rows.push(["Where", d.meetingUrl ? `<a href="${safeHref(d.meetingUrl)}" style="color:inherit;word-break:break-all">${esc(d.meetingUrl)}</a>` : "Details to follow"]);
  return rows;
}

export function interviewScheduled(d: InterviewEmailData): RenderedEmail {
  const when = formatWhen(d.start, d.timeZone);
  const name = firstName(d.recipientName);
  const forCandidate = d.audience === "candidate";
  const intro = forCandidate
    ? `${esc(d.orgName)} has scheduled <strong>${esc(d.interviewTitle)}</strong> with you for the ${esc(d.jobTitle)} role.`
    : `You're on the panel for <strong>${esc(d.interviewTitle)}</strong> with ${esc(d.candidateName)}.`;
  const cta = forCandidate
    ? d.meetingUrl && button("Join the meeting", d.meetingUrl, d.accent)
    : d.applicationUrl && button("Open candidate", d.applicationUrl, d.accent);

  return {
    subject: subject(
      forCandidate ? `Interview scheduled: ${d.interviewTitle} with ${d.orgName}` : `Interview: ${d.candidateName}, ${d.interviewTitle}`,
    ),
    html: layout({
      preheader: `${d.interviewTitle} on ${when}`,
      brand: d.orgName,
      accent: d.accent,
      footer: forCandidate
        ? `You're getting this because you applied for a role at ${d.orgName}.`
        : `You're getting this because you're on an interview panel at ${d.orgName}.`,
      body: [
        heading(forCandidate ? "Your interview is scheduled" : "You have an interview"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(intro),
        details(interviewRows(d, when)),
        cta || "",
        para("A calendar invite is attached. Add it to your calendar to see the time in your own time zone.", { muted: true, small: true }),
        forCandidate ? para("Need to change the time? Reply to this email and let the team know.", { muted: true, small: true }) : "",
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      forCandidate
        ? `${d.orgName} has scheduled ${d.interviewTitle} with you for the ${d.jobTitle} role.`
        : `You're on the panel for ${d.interviewTitle} with ${d.candidateName} (${d.jobTitle}).`,
      "",
      `When: ${when}`,
      `Length: ${duration(d.durationMinutes)}`,
      d.interviewerNames.length ? `${forCandidate ? "With" : "Panel"}: ${list(d.interviewerNames)}` : null,
      `Where: ${d.meetingUrl ?? "Details to follow"}`,
      !forCandidate && d.applicationUrl ? `\nCandidate: ${d.applicationUrl}` : null,
      "",
      "A calendar invite is attached.",
      forCandidate ? "Need to change the time? Reply to this email and let the team know." : null,
    ]),
  };
}

export function interviewCancelled(d: InterviewEmailData): RenderedEmail {
  const when = formatWhen(d.start, d.timeZone);
  const name = firstName(d.recipientName);
  const forCandidate = d.audience === "candidate";
  const what = forCandidate
    ? `${esc(d.interviewTitle)} with ${esc(d.orgName)} on ${esc(when)} has been cancelled.`
    : `${esc(d.interviewTitle)} with ${esc(d.candidateName)} on ${esc(when)} has been cancelled.`;

  return {
    subject: subject(forCandidate ? `Interview cancelled: ${d.interviewTitle} with ${d.orgName}` : `Cancelled: ${d.candidateName}, ${d.interviewTitle}`),
    html: layout({
      preheader: `${d.interviewTitle} on ${when} is cancelled`,
      brand: d.orgName,
      accent: d.accent,
      footer: forCandidate
        ? `You're getting this because you applied for a role at ${d.orgName}.`
        : `You're getting this because you were on an interview panel at ${d.orgName}.`,
      body: [
        heading("Interview cancelled"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(what),
        para(
          forCandidate
            ? "Your application is still open. The team will be in touch if they'd like to find another time."
            : "The calendar event is removed when you open the attached update.",
          { muted: true },
        ),
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      forCandidate
        ? `${d.interviewTitle} with ${d.orgName} on ${when} has been cancelled.`
        : `${d.interviewTitle} with ${d.candidateName} on ${when} has been cancelled.`,
      "",
      forCandidate
        ? "Your application is still open. The team will be in touch if they'd like to find another time."
        : "The calendar event is removed when you open the attached update.",
    ]),
  };
}

// ---------------------------------------------------------------------------
// Hiring teams
// ---------------------------------------------------------------------------

export type NewApplicationData = {
  recipientName: string | null;
  candidateName: string;
  candidateLocation: string | null;
  jobTitle: string;
  orgName: string;
  accent?: string;
  applicationUrl: string;
  /** How many fields Claude filled from the resume (the candidate reviewed them). */
  aiFilledCount: number;
  hasResume: boolean;
};

export function newApplication(d: NewApplicationData): RenderedEmail {
  const name = firstName(d.recipientName);
  const rows: [string, string][] = [
    ["Candidate", esc(d.candidateName)],
    ["Role", esc(d.jobTitle)],
  ];
  if (d.candidateLocation) rows.push(["Location", esc(d.candidateLocation)]);
  rows.push(["Resume", d.hasResume ? "Attached to the application" : "Not provided"]);

  return {
    subject: subject(`New applicant for ${d.jobTitle}: ${d.candidateName}`),
    html: layout({
      preheader: `${d.candidateName} applied for ${d.jobTitle}.`,
      brand: d.orgName,
      accent: d.accent,
      footer: `You're getting this because you posted ${d.jobTitle} at ${d.orgName}.`,
      body: [
        heading("New application"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(`<strong>${esc(d.candidateName)}</strong> just applied for ${esc(d.jobTitle)}.`),
        details(rows),
        button("Review application", d.applicationUrl, d.accent),
        d.aiFilledCount > 0
          ? para(
              `${d.aiFilledCount} ${d.aiFilledCount === 1 ? "field was" : "fields were"} filled from the resume and checked by the candidate before sending.`,
              { muted: true, small: true },
            )
          : "",
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      `${d.candidateName} just applied for ${d.jobTitle}.`,
      d.candidateLocation ? `Location: ${d.candidateLocation}` : null,
      `Resume: ${d.hasResume ? "attached to the application" : "not provided"}`,
      "",
      `Review it: ${d.applicationUrl}`,
    ]),
  };
}

export type TeamInviteData = {
  inviterName: string | null;
  orgName: string;
  role: InviteRole;
  acceptUrl: string;
  expiresInDays: number;
};

export function teamInvite(d: TeamInviteData): RenderedEmail {
  const role = INVITE_ROLES.find((r) => r.value === d.role);
  const who = d.inviterName?.trim() || "A teammate";
  const roleText = role ? `${role.label.toLowerCase()}` : "team member";
  return {
    subject: subject(`${who} invited you to join ${d.orgName} on Wexley`),
    html: layout({
      preheader: `Join ${d.orgName} on Wexley as ${roleText === "admin" ? "an" : "a"} ${roleText}.`,
      brand: "Wexley",
      footer: `You're getting this because ${who} invited this address to ${d.orgName}. If you weren't expecting it, you can ignore this email.`,
      body: [
        heading(`Join ${d.orgName} on Wexley`),
        para(`${esc(who)} invited you to join <strong>${esc(d.orgName)}</strong> as ${roleText === "admin" ? "an" : "a"} <strong>${esc(roleText)}</strong>.`),
        role ? para(esc(`${role.label}s: ${role.description.charAt(0).toLowerCase()}${role.description.slice(1)}.`), { muted: true }) : "",
        button("Accept invitation", d.acceptUrl),
        para(
          `This invitation expires in ${d.expiresInDays} days. If the button doesn't work, paste this link into your browser:<br><a href="${safeHref(d.acceptUrl)}" style="color:#57534e;word-break:break-all">${esc(d.acceptUrl)}</a>`,
          { muted: true, small: true },
        ),
      ].join(""),
    }),
    text: plain([
      `${who} invited you to join ${d.orgName} on Wexley as ${roleText === "admin" ? "an" : "a"} ${roleText}.`,
      "",
      `Accept the invitation: ${d.acceptUrl}`,
      "",
      `This invitation expires in ${d.expiresInDays} days. If you weren't expecting it, you can ignore this email.`,
    ]),
  };
}
