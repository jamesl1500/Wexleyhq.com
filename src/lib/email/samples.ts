import { DEFAULT_REJECTION_MESSAGE } from "@/lib/dashboard/rejection";
import { site } from "@/lib/marketing/site";
import { DEFAULT_UPDATE } from "@/lib/replies";
import {
  applicationReceived,
  applicationRejected,
  applicationUpdate,
  applicationWithdrawn,
  deletionRequested,
  interviewCancelled,
  interviewResponse,
  interviewScheduled,
  newApplication,
  newLead,
  secondLookInvite,
  teamInvite,
  type InterviewEmailData,
  type RenderedEmail,
} from "./templates";

/** Sample data for every template: the /dev/emails preview and the template tests. */

const interview: Omit<InterviewEmailData, "audience" | "recipientName"> = {
  candidateName: "Ada Lovelace",
  orgName: "Northwind Labs",
  jobTitle: "Senior Backend Engineer",
  interviewTitle: "Technical interview",
  start: new Date("2026-12-15T19:00:00Z"),
  durationMinutes: 60,
  timeZone: "America/New_York",
  meetingUrl: "https://meet.google.com/abc-defg-hij",
  interviewerNames: ["Grace Hopper", "Alan Turing"],
  accent: "#4f46e5",
};

export const EMAIL_SAMPLES: Record<string, { label: string; render: () => RenderedEmail }> = {
  application_received: {
    label: "Candidate: application received",
    render: () =>
      applicationReceived({
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        accent: "#4f46e5",
        careersUrl: `${site.url}/jobs/northwind`,
        portalUrl: `${site.url}/candidate`,
      }),
  },
  application_rejected: {
    label: "Candidate: not moving forward",
    render: () =>
      applicationRejected({
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        accent: "#4f46e5",
        message: DEFAULT_REJECTION_MESSAGE,
        careersUrl: `${site.url}/jobs/northwind`,
      }),
  },
  application_rejected_feedback: {
    label: "Candidate: not moving forward, with feedback",
    render: () =>
      applicationRejected({
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        accent: "#4f46e5",
        message: DEFAULT_REJECTION_MESSAGE,
        careersUrl: `${site.url}/jobs/northwind`,
        feedback: {
          text: "You explained your trade-offs clearly, and we could follow your thinking throughout. We were looking for more depth on keeping cached data correct as it changes. Working through a few real invalidation problems would be good practice.",
          aiDrafted: true,
        },
        futureRolesUrl: `${site.url}/candidate/applications/sample`,
      }),
  },
  second_look_invite: {
    label: "Candidate: invited to apply for another role",
    render: () =>
      secondLookInvite({
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        pastJobTitle: "Senior Backend Engineer",
        jobTitle: "Platform Engineer",
        accent: "#4f46e5",
        jobUrl: `${site.url}/jobs/northwind/platform-engineer?source=second_look`,
        portalUrl: `${site.url}/candidate/applications/sample`,
      }),
  },
  interview_scheduled_candidate: {
    label: "Candidate: interview scheduled",
    render: () =>
      interviewScheduled({
        ...interview,
        audience: "candidate",
        recipientName: "Ada Lovelace",
        portalUrl: `${site.url}/candidate/applications/sample`,
      }),
  },
  interview_cancelled_candidate: {
    label: "Candidate: interview cancelled",
    render: () => interviewCancelled({ ...interview, audience: "candidate", recipientName: "Ada Lovelace" }),
  },
  new_application: {
    label: "Team: new application",
    render: () =>
      newApplication({
        recipientName: "Grace Hopper",
        candidateName: "Ada Lovelace",
        candidateLocation: "London, UK",
        jobTitle: "Senior Backend Engineer",
        orgName: "Northwind Labs",
        accent: "#4f46e5",
        applicationUrl: `${site.url}/dashboard/applications/sample`,
        aiFilledCount: 6,
        hasResume: true,
      }),
  },
  interview_scheduled_panel: {
    label: "Team: interview scheduled (panel)",
    render: () =>
      interviewScheduled({
        ...interview,
        audience: "interviewer",
        recipientName: "Grace Hopper",
        applicationUrl: `${site.url}/dashboard/applications/sample`,
      }),
  },
  interview_cancelled_panel: {
    label: "Team: interview cancelled (panel)",
    render: () => interviewCancelled({ ...interview, audience: "interviewer", recipientName: "Grace Hopper" }),
  },
  interview_response_confirmed: {
    label: "Team: candidate confirmed an interview",
    render: () =>
      interviewResponse({
        recipientName: "Grace Hopper",
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        interviewTitle: "Technical interview",
        start: interview.start,
        timeZone: "America/New_York",
        response: "confirmed",
        note: null,
        accent: "#4f46e5",
        applicationUrl: `${site.url}/dashboard/applications/sample`,
      }),
  },
  interview_response_reschedule: {
    label: "Team: candidate asked for another time",
    render: () =>
      interviewResponse({
        recipientName: "Grace Hopper",
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        interviewTitle: "Technical interview",
        start: interview.start,
        timeZone: "America/New_York",
        response: "reschedule_requested",
        note: "Any weekday after 3pm Eastern next week works.\nThursday morning is also fine.",
        accent: "#4f46e5",
        applicationUrl: `${site.url}/dashboard/applications/sample`,
      }),
  },
  application_update: {
    label: "Candidate: update from the team",
    render: () =>
      applicationUpdate({
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        message: DEFAULT_UPDATE,
        accent: "#4f46e5",
        portalUrl: `${site.url}/candidate/applications/sample`,
      }),
  },
  application_withdrawn: {
    label: "Team: candidate withdrew",
    render: () =>
      applicationWithdrawn({
        recipientName: "Grace Hopper",
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        jobTitle: "Senior Backend Engineer",
        reason: "I accepted another offer.",
        accent: "#4f46e5",
        applicationUrl: `${site.url}/dashboard/applications/sample`,
      }),
  },
  deletion_requested: {
    label: "Admins: candidate asked for deletion",
    render: () =>
      deletionRequested({
        recipientName: "Grace Hopper",
        candidateName: "Ada Lovelace",
        orgName: "Northwind Labs",
        accent: "#4f46e5",
        applicationUrl: `${site.url}/dashboard/applications/sample`,
      }),
  },
  new_lead: {
    label: "Sales: new demo request",
    render: () =>
      newLead({
        fullName: "Ada Lovelace",
        email: "ada@northwind.example",
        company: "Northwind Labs",
        jobTitle: "Head of People",
        companySize: "51-200",
        hiringVolume: "10-30 hires a year",
        currentAts: "Spreadsheets",
        plan: "growth",
        message: "We'd like to see how the resume autofill works.",
        source: "google / cpc / spring",
      }),
  },
  team_invite: {
    label: "Team: invitation",
    render: () =>
      teamInvite({
        inviterName: "Grace Hopper",
        orgName: "Northwind Labs",
        role: "recruiter",
        acceptUrl: `${site.url}/invite/sample-token`,
        expiresInDays: 14,
      }),
  },
};
