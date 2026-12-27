import { INVITE_ROLES, type InviteRole } from "@/lib/auth/onboarding";
import { FEEDBACK_AI_NOTE, FEEDBACK_HEADING, fillMessage } from "@/lib/dashboard/rejection";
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
  /** The date they were promised a reply by, like "January 9". */
  replyBy?: string | null;
  candidateName: string;
  orgName: string;
  jobTitle: string;
  accent?: string;
  logoUrl?: string | null;
  careersUrl: string;
  /** The candidate portal, where they can follow the application. */
  portalUrl: string;
};

export function applicationReceived(d: ApplicationReceivedData): RenderedEmail {
  const name = firstName(d.candidateName);
  const greeting = name ? `Hi ${name},` : "Hi,";
  return {
    subject: subject(`We received your application for ${d.jobTitle}`),
    html: layout({
      preheader: `Thanks for applying to ${d.orgName}. Here's what happens next.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you applied for a role at ${d.orgName}.`,
      body: [
        heading("Application received"),
        para(esc(greeting)),
        para(`Thanks for applying for <strong>${esc(d.jobTitle)}</strong> at ${esc(d.orgName)}. Your application is with the hiring team now.`),
        steps([
          ["The team reviews it", `The hiring team at ${d.orgName} will read your application.`],
          [d.replyBy ? `You'll hear back by ${d.replyBy}` : "You'll hear back by email", "Any updates about this role will come to this address."],
          ["Next steps", "If it's a fit, they'll reach out to set up a conversation."],
        ]),
        button("Track your application", d.portalUrl, d.accent),
        para("Sign in with this email address to see where your application stands, any time.", { muted: true, small: true }),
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
      d.replyBy ? `2. You'll hear back by ${d.replyBy}. Any updates will come to this address.` : "2. Any updates about this role will come to this address.",
      "3. If it's a fit, they'll reach out to set up a conversation.",
      "",
      `Track your application (sign in with this email): ${d.portalUrl}`,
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
  logoUrl?: string | null;
  /** Interviewers only: the candidate's page in the dashboard. */
  applicationUrl?: string;
  /** Candidates only: the application in the portal, to confirm or ask for another time. */
  portalUrl?: string;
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
      logoUrl: d.logoUrl,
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
        forCandidate && d.portalUrl
          ? para(
              `Please <a href="${safeHref(d.portalUrl)}" style="color:inherit;font-weight:600">confirm you can make it or ask for another time</a>. You can also reply to this email.`,
              { small: true },
            )
          : forCandidate
            ? para("Need to change the time? Reply to this email and let the team know.", { muted: true, small: true })
            : "",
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
      forCandidate && d.portalUrl ? `Confirm or ask for another time: ${d.portalUrl}` : null,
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
      logoUrl: d.logoUrl,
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
  logoUrl?: string | null;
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
      logoUrl: d.logoUrl,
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

export type InterviewResponseData = {
  recipientName: string | null;
  candidateName: string;
  orgName: string;
  jobTitle: string;
  interviewTitle: string;
  start: Date;
  timeZone: string;
  response: "confirmed" | "reschedule_requested";
  note: string | null;
  accent?: string;
  logoUrl?: string | null;
  applicationUrl: string;
};

export function interviewResponse(d: InterviewResponseData): RenderedEmail {
  const when = formatWhen(d.start, d.timeZone);
  const name = firstName(d.recipientName);
  const confirmed = d.response === "confirmed";
  const headline = confirmed ? `${d.candidateName} confirmed ${d.interviewTitle}` : `${d.candidateName} asked for another time`;
  return {
    subject: subject(confirmed ? `Confirmed: ${d.candidateName}, ${d.interviewTitle}` : `New time requested: ${d.candidateName}, ${d.interviewTitle}`),
    html: layout({
      preheader: confirmed ? `${d.candidateName} will be there on ${when}.` : `${d.candidateName} can't make ${when}.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you scheduled this interview at ${d.orgName}.`,
      body: [
        heading(confirmed ? "Interview confirmed" : "New time requested"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(
          confirmed
            ? `<strong>${esc(d.candidateName)}</strong> confirmed they can make <strong>${esc(d.interviewTitle)}</strong> on ${esc(when)}.`
            : `<strong>${esc(d.candidateName)}</strong> can't make <strong>${esc(d.interviewTitle)}</strong> on ${esc(when)} and asked for another time.`,
        ),
        d.note
          ? details([
              ["Role", esc(d.jobTitle)],
              [confirmed ? "Note" : "Times that work", esc(d.note).replace(/\n/g, "<br>")],
            ])
          : details([["Role", esc(d.jobTitle)]]),
        button(confirmed ? "Open candidate" : "Reschedule", d.applicationUrl, d.accent),
        confirmed ? "" : para("Cancel this interview and schedule a new one; the candidate gets a fresh invite.", { muted: true, small: true }),
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      headline + (confirmed ? ` on ${when}.` : ` (was ${when}).`),
      `Role: ${d.jobTitle}`,
      d.note ? `${confirmed ? "Note" : "Times that work"}: ${d.note}` : null,
      "",
      `${confirmed ? "Open candidate" : "Reschedule"}: ${d.applicationUrl}`,
    ]),
  };
}

export type ApplicationWithdrawnData = {
  recipientName: string | null;
  candidateName: string;
  orgName: string;
  jobTitle: string;
  reason: string | null;
  accent?: string;
  logoUrl?: string | null;
  applicationUrl: string;
};

export function applicationWithdrawn(d: ApplicationWithdrawnData): RenderedEmail {
  const name = firstName(d.recipientName);
  return {
    subject: subject(`${d.candidateName} withdrew from ${d.jobTitle}`),
    html: layout({
      preheader: `${d.candidateName} withdrew their application.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you posted ${d.jobTitle} at ${d.orgName}.`,
      body: [
        heading("Application withdrawn"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(`<strong>${esc(d.candidateName)}</strong> withdrew their application for ${esc(d.jobTitle)}.`),
        d.reason ? details([["Their reason", esc(d.reason).replace(/\n/g, "<br>")]]) : "",
        button("Open candidate", d.applicationUrl, d.accent),
        para("Any upcoming interviews with them are still on the calendar. Cancel them from the candidate's page.", { muted: true, small: true }),
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      `${d.candidateName} withdrew their application for ${d.jobTitle}.`,
      d.reason ? `Their reason: ${d.reason}` : null,
      "",
      `Open candidate: ${d.applicationUrl}`,
      "Any upcoming interviews with them are still on the calendar. Cancel them from the candidate's page.",
    ]),
  };
}

export type DeletionRequestedData = {
  recipientName: string | null;
  candidateName: string;
  orgName: string;
  accent?: string;
  logoUrl?: string | null;
  applicationUrl: string;
};

export function deletionRequested(d: DeletionRequestedData): RenderedEmail {
  const name = firstName(d.recipientName);
  const next =
    "Privacy laws often set a deadline for answering, and hiring rules may require you to keep some records. Check what applies to you, then delete the candidate from the bottom of their page.";
  return {
    subject: subject(`${d.candidateName} asked you to delete their data`),
    html: layout({
      preheader: `${d.candidateName} wants ${d.orgName} to delete their data.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you're an admin of ${d.orgName}.`,
      body: [
        heading("Data deletion request"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(`<strong>${esc(d.candidateName)}</strong> asked ${esc(d.orgName)} to delete everything it holds on them.`),
        para(esc(next)),
        button("Open candidate", d.applicationUrl, d.accent),
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      `${d.candidateName} asked ${d.orgName} to delete everything it holds on them.`,
      "",
      next,
      "",
      `Open candidate: ${d.applicationUrl}`,
    ]),
  };
}

export type NewLeadData = {
  fullName: string | null;
  email: string;
  company: string | null;
  jobTitle: string | null;
  companySize: string | null;
  hiringVolume: string | null;
  currentAts: string | null;
  plan: string | null;
  message: string | null;
  source: string | null;
};

/** Tells sales a visitor asked for a demo. */
export function newLead(d: NewLeadData): RenderedEmail {
  const who = d.fullName || d.email;
  const rows: [string, string | null][] = [
    ["Name", d.fullName],
    ["Email", d.email],
    ["Company", d.company],
    ["Role", d.jobTitle],
    ["Company size", d.companySize],
    ["Hiring volume", d.hiringVolume],
    ["Current ATS", d.currentAts],
    ["Plan", d.plan],
    ["Came from", d.source],
  ];
  const filled = rows.filter((r): r is [string, string] => !!r[1]);
  return {
    subject: subject(`New demo request: ${who}${d.company ? ` (${d.company})` : ""}`),
    html: layout({
      preheader: `${who} asked for a demo.`,
      brand: "Wexley",
      footer: "You're getting this because new demo requests go to sales.",
      body: [
        heading("New demo request"),
        details(filled.map(([label, value]) => [label, esc(value)])),
        d.message ? para(`<strong>Message</strong><br>${esc(d.message).replace(/\r?\n/g, "<br>")}`) : "",
        para("Reply to this email to answer them directly.", { muted: true, small: true }),
      ].join(""),
    }),
    text: plain([
      "New demo request",
      "",
      ...filled.map(([label, value]) => `${label}: ${value}`),
      ...(d.message ? ["", "Message:", d.message] : []),
      "",
      "Reply to this email to answer them directly.",
    ]),
  };
}

export type ApplicationRejectedData = {
  candidateName: string;
  orgName: string;
  jobTitle: string;
  accent?: string;
  logoUrl?: string | null;
  /** The workspace's message, placeholders not yet filled. */
  message: string;
  careersUrl: string;
  /** A note about their interviews that a person on the team wrote or approved. */
  feedback?: { text: string; aiDrafted: boolean } | null;
  /** For people who were interviewed: where to say they're open to other roles. */
  futureRolesUrl?: string | null;
};

/**
 * A kind "not moving forward". The internal reason never appears: the only text
 * is the workspace's own message and any feedback approved for the candidate,
 * both plain text (escaped, paragraphs kept).
 */
export function applicationRejected(d: ApplicationRejectedData): RenderedEmail {
  const name = firstName(d.candidateName);
  const greeting = name ? `Hi ${name},` : "Hi,";
  const body = fillMessage(d.message, { firstName: name, jobTitle: d.jobTitle, company: d.orgName });
  const paragraphs = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const feedback = d.feedback?.text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) ?? [];
  const aiNote = feedback.length && d.feedback?.aiDrafted ? FEEDBACK_AI_NOTE : null;
  return {
    subject: subject(`An update on your application to ${d.orgName}`),
    html: layout({
      preheader: `About your application for ${d.jobTitle}.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you applied for ${d.jobTitle} at ${d.orgName}.`,
      body: [
        para(esc(greeting)),
        ...paragraphs.map((p) => para(esc(p).replace(/\n/g, "<br>"))),
        ...(feedback.length ? [para(`<strong>${esc(FEEDBACK_HEADING)}</strong>`), ...feedback.map((p) => para(esc(p).replace(/\n/g, "<br>")))] : []),
        aiNote ? para(esc(aiNote), { muted: true, small: true }) : "",
        para(esc(`The ${d.orgName} hiring team`)),
        divider(),
        d.futureRolesUrl
          ? para(`Open to other roles at ${esc(d.orgName)}? <a href="${safeHref(d.futureRolesUrl)}" style="color:inherit">Ask them to keep you in mind</a>.`, { muted: true, small: true })
          : "",
        para(`<a href="${safeHref(d.careersUrl)}" style="color:inherit">See other open roles at ${esc(d.orgName)}</a>`, { muted: true, small: true }),
      ].join(""),
    }),
    text: plain([
      greeting,
      "",
      ...paragraphs.flatMap((p) => [p, ""]),
      ...(feedback.length ? [FEEDBACK_HEADING, "", ...feedback.flatMap((p) => [p, ""])] : []),
      ...(aiNote ? [aiNote, ""] : []),
      `The ${d.orgName} hiring team`,
      "",
      ...(d.futureRolesUrl ? [`Open to other roles? Ask them to keep you in mind: ${d.futureRolesUrl}`] : []),
      `Other open roles: ${d.careersUrl}`,
    ]),
  };
}

export type SecondLookInviteData = {
  candidateName: string;
  orgName: string;
  /** The job they interviewed for, and the one they're invited to. */
  pastJobTitle: string;
  jobTitle: string;
  accent?: string;
  logoUrl?: string | null;
  jobUrl: string;
  /** Where they can turn these off. */
  portalUrl: string;
};

/** "We remembered you": sent only to people who asked to hear about other roles. */
export function secondLookInvite(d: SecondLookInviteData): RenderedEmail {
  const name = firstName(d.candidateName);
  const greeting = name ? `Hi ${name},` : "Hi,";
  const why = `When you interviewed with us for ${d.pastJobTitle}, you said you were open to other roles. We've opened one we'd like you to look at: ${d.jobTitle}.`;
  const next = "If it interests you, we'd be glad to see your application. If not, there's nothing you need to do.";
  return {
    subject: subject(`${d.orgName} thought of you for ${d.jobTitle}`),
    html: layout({
      preheader: `You said you were open to other roles at ${d.orgName}.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you told ${d.orgName} you're open to other roles.`,
      body: [
        para(esc(greeting)),
        para(esc(why)),
        para(esc(next)),
        button("See the role", d.jobUrl, d.accent),
        para(esc(`The ${d.orgName} hiring team`)),
        divider(),
        para(`<a href="${safeHref(d.portalUrl)}" style="color:inherit">Stop hearing about other roles</a>`, { muted: true, small: true }),
      ].join(""),
    }),
    text: plain([greeting, "", why, "", next, "", `See the role: ${d.jobUrl}`, "", `The ${d.orgName} hiring team`, "", `Stop hearing about other roles: ${d.portalUrl}`]),
  };
}

export type ApplicationUpdateData = {
  candidateName: string;
  orgName: string;
  jobTitle: string;
  /** Written by the team. Plain text. */
  message: string;
  accent?: string;
  logoUrl?: string | null;
  /** The application in the candidate portal. */
  portalUrl: string;
};

/** A note from the team while there's no decision yet. */
export function applicationUpdate(d: ApplicationUpdateData): RenderedEmail {
  const name = firstName(d.candidateName);
  const greeting = name ? `Hi ${name},` : "Hi,";
  const paragraphs = d.message.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return {
    subject: subject(`An update on your application to ${d.orgName}`),
    html: layout({
      preheader: `About your application for ${d.jobTitle}.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you applied for ${d.jobTitle} at ${d.orgName}.`,
      body: [
        para(esc(greeting)),
        para(`This is about your application for <strong>${esc(d.jobTitle)}</strong>.`),
        ...paragraphs.map((p) => para(esc(p).replace(/\n/g, "<br>"))),
        para(esc(`The ${d.orgName} hiring team`)),
        button("Track your application", d.portalUrl, d.accent),
      ].join(""),
    }),
    text: plain([
      greeting,
      "",
      `This is about your application for ${d.jobTitle}.`,
      "",
      ...paragraphs.flatMap((p) => [p, ""]),
      `The ${d.orgName} hiring team`,
      "",
      `Track your application (sign in with this email): ${d.portalUrl}`,
    ]),
  };
}

export type SlotsOfferedData = {
  candidateName: string;
  orgName: string;
  jobTitle: string;
  interviewTitle: string;
  slots: Date[];
  durationMinutes: number;
  /** The scheduler's zone. The portal shows each time in the candidate's own zone. */
  timeZone: string;
  interviewerNames: string[];
  accent?: string;
  logoUrl?: string | null;
  /** The application in the candidate portal, where they pick. */
  portalUrl: string;
};

/** Ask the candidate to pick one of the offered times in the portal. */
export function interviewSlotsOffered(d: SlotsOfferedData): RenderedEmail {
  const name = firstName(d.candidateName);
  const times = d.slots.map((s) => formatWhen(s, d.timeZone));
  return {
    subject: subject(`Pick a time: ${d.interviewTitle} with ${d.orgName}`),
    html: layout({
      preheader: `Choose a time for ${d.interviewTitle}.`,
      brand: d.orgName,
      logoUrl: d.logoUrl,
      accent: d.accent,
      footer: `You're getting this because you applied for ${d.jobTitle} at ${d.orgName}.`,
      body: [
        heading("Choose your interview time"),
        para(esc(name ? `Hi ${name},` : "Hi,")),
        para(
          `${esc(d.orgName)} would like to set up <strong>${esc(d.interviewTitle)}</strong> (${esc(duration(d.durationMinutes))}) for the ${esc(d.jobTitle)} role${
            d.interviewerNames.length ? ` with ${esc(list(d.interviewerNames))}` : ""
          }. Pick the time that suits you best:`,
        ),
        details(times.map((t, i) => [i === 0 ? "Times" : "", esc(t)] as [string, string])),
        button("Choose a time", d.portalUrl, d.accent),
        para(
          "Times can fill up, so the sooner the better. If none of them work, you can ask for others from the same page.",
          { muted: true, small: true },
        ),
      ].join(""),
    }),
    text: plain([
      name ? `Hi ${name},` : "Hi,",
      "",
      `${d.orgName} would like to set up ${d.interviewTitle} (${duration(d.durationMinutes)}) for the ${d.jobTitle} role${
        d.interviewerNames.length ? ` with ${list(d.interviewerNames)}` : ""
      }. Pick the time that suits you best:`,
      "",
      ...times.map((t) => `- ${t}`),
      "",
      `Choose a time: ${d.portalUrl}`,
      "",
      "If none of them work, you can ask for others from the same page.",
    ]),
  };
}
