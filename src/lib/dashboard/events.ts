import { sourceLabel } from "@/lib/apply/source";
import { rejectionCategoryLabel } from "./rejection";

/** Turn audit-trail events into readable lines for the activity timeline. */

type Payload = Record<string, unknown> | null | undefined;

const RECOMMENDATION_TEXT: Record<string, string> = {
  strong_yes: "strong yes",
  yes: "yes",
  no: "no",
  strong_no: "strong no",
};

const str =(v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

const UPDATED_FIELD_TEXT: Record<string, string> = {
  full_name: "name",
  phone: "phone",
  location: "location",
  linkedin_url: "LinkedIn",
  github_url: "GitHub",
  portfolio_url: "portfolio link",
};

const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function listText(parts: string[]): string {
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
}

/** Things candidates do themselves. These have no actor, and neither do events whose author deleted their account. */
const CANDIDATE_EVENTS = new Set([
  "application.submitted",
  "application.withdrawn",
  "application.updated",
  "interview.response",
  "candidate.deletion_requested",
]);

export function isCandidateEvent(type: string, payload: unknown): boolean {
  if (CANDIDATE_EVENTS.has(type)) return true;
  return Boolean(payload && typeof payload === "object" && (payload as Record<string, unknown>).picked_by === "candidate");
}

export function describeEvent(type: string, payload: Payload): string {
  const p = payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
  switch (type) {
    case "application.submitted": {
      const source = str(p.source);
      return source ? `Applied via ${sourceLabel(source)}` : "Applied";
    }
    case "stage_changed": {
      const to = str(p.to) ?? "another stage";
      if (p.to_kind === "rejected") {
        const why = [rejectionCategoryLabel(p.category), str(p.reason)].filter(Boolean).join(". ");
        const emailed = str(p.email_at) ? (str(p.feedback) ? " · email with feedback scheduled" : " · email scheduled") : "";
        return `${why ? `Rejected: ${why}` : "Rejected"}${emailed}`;
      }
      if (p.to_kind === "hired") return "Marked as hired";
      const from = str(p.from);
      return from ? `Moved from ${from} to ${to}` : `Moved to ${to}`;
    }
    case "interview.scheduled": {
      const title = str(p.title);
      if (p.picked_by === "candidate") return `Candidate picked a time for ${title ?? "the interview"}`;
      return title ? `Scheduled ${title}` : "Scheduled an interview";
    }
    case "interview.slots_offered": {
      const title = str(p.title) ?? "an interview";
      const n = typeof p.count === "number" ? p.count : null;
      return `Offered ${n ? `${n} ${n === 1 ? "time" : "times"}` : "times"} for ${title}`;
    }
    case "interview.cancelled": {
      const title = str(p.title);
      return title ? `Cancelled ${title}` : "Cancelled an interview";
    }
    case "scorecard.submitted": {
      const rec = typeof p.recommendation === "string" ? RECOMMENDATION_TEXT[p.recommendation] : undefined;
      return rec ? `Submitted a scorecard: ${rec}` : "Submitted a scorecard";
    }
    case "interview.response": {
      const title = str(p.title) ?? "the interview";
      return p.response === "confirmed" ? `Candidate confirmed ${title}` : `Candidate asked for another time for ${title}`;
    }
    case "application.withdrawn": {
      const reason = str(p.reason);
      return reason ? `Candidate withdrew: ${reason}` : "Candidate withdrew";
    }
    case "application.updated": {
      const fields = strings(p.fields).map((f) => UPDATED_FIELD_TEXT[f] ?? f.replace(/_/g, " "));
      const answers = strings(p.answers).length;
      const parts = [...fields, ...(answers ? [answers === 1 ? "1 answer" : `${answers} answers`] : [])];
      return parts.length ? `Candidate updated their application: ${listText(parts)}` : "Candidate updated their application";
    }
    case "candidate.update_sent": {
      const message = str(p.message);
      return message ? `Emailed the candidate: “${message}”` : "Emailed the candidate an update";
    }
    case "candidate.second_look": {
      const job = str(p.job);
      return job ? `Invited to apply for ${job}` : "Invited to apply for another role";
    }
    case "candidate.deletion_requested":
      return "Candidate asked for their data to be deleted";
    default:
      return type.replace(/[._]/g, " ");
  }
}
