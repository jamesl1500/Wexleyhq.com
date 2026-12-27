import type { Faq } from "../seo";

export type MockupKey = "autofill" | "careers" | "pipeline" | "scorecard" | "application" | "permissions";

export type FeaturePage = {
  slug: string;
  name: string;
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  headline: string;
  lead: string;
  hero: MockupKey;
  steps: { title: string; body: string }[];
  benefits: { title: string; body: string }[];
  sections: { eyebrow: string; title: string; body: string; points: string[]; mockup: MockupKey }[];
  faqs: Faq[];
};

export const features: FeaturePage[] = [
  {
    slug: "resume-autofill",
    name: "Resume autofill",
    seoTitle: "Resume Autofill for Job Applications",
    seoDescription:
      "Let candidates upload a resume and review a finished application. Wexley uses Claude to read PDF and Word resumes and pre-fill contact details, links and your custom questions, with every AI-filled field clearly marked.",
    eyebrow: "Resume autofill",
    headline: "The application fills itself in. The candidate stays in control.",
    lead:
      "Candidates upload a PDF or Word resume and Wexley fills in the application for them: contact details, links and the custom questions you've marked as answerable from a resume. Every filled field is badged and editable, so what you receive is what they confirmed.",
    hero: "autofill",
    steps: [
      {
        title: "Upload",
        body: "The resume goes straight from the browser to private storage through a one-time signed URL. Nothing passes through a third-party form tool.",
      },
      {
        title: "Read",
        body: "Claude reads the document, including PDFs as native documents and Word files as text, and returns answers constrained to your form's schema.",
      },
      {
        title: "Review",
        body: "Only empty fields are filled. Each one shows a “From your resume” badge until the candidate edits it, and then it's theirs.",
      },
      {
        title: "Submit",
        body: "One transaction creates or matches the candidate, links the resume, places the application in the first stage and records an audit event.",
      },
    ],
    benefits: [
      {
        title: "Fewer abandoned applications",
        body: "Long forms are the main reason candidates drop off. Wexley turns a ten-minute form into a quick review, so more of the people you want finish applying.",
      },
      {
        title: "Your questions, pre-answered",
        body: "Mark a custom question as answerable from the resume, like years of experience with a tool or a current certification, and it's filled too.",
      },
      {
        title: "Never overwrites the candidate",
        body: "If a candidate has already typed something, autofill leaves it alone. People trust a form that respects what they entered.",
      },
      {
        title: "Field-level provenance",
        body: "Every application records which fields the candidate kept unchanged from the resume, so you can see exactly how much the AI contributed.",
      },
      {
        title: "PDF and Word",
        body: "Supports the formats candidates actually have. File type is verified by its contents, not just its name or extension.",
      },
      {
        title: "Graceful fallback",
        body: "If a resume can't be read, the candidate sees a clear message and fills the form normally. Nobody gets stuck.",
      },
    ],
    sections: [
      {
        eyebrow: "Built for trust",
        title: "Autofill that shows its work",
        body: "Autofill only helps if candidates can tell what it did. Wexley marks every pre-filled field, lets candidates change anything, and removes the marker the moment they do.",
        points: [
          "“From your resume” badge on every AI-filled field",
          "Editing a field removes its AI marker automatically",
          "A clear summary before submit: “We filled 7 fields. Please check them.”",
          "Works with your custom questions, not just name and email",
        ],
        mockup: "autofill",
      },
      {
        eyebrow: "For recruiters",
        title: "See what the candidate confirmed, not just what was parsed",
        body: "Wexley stores which fields were kept from the resume and which the candidate wrote or changed. That gives you complete applications and an honest picture of parsing accuracy.",
        points: [
          "Complete, structured applications from the first click",
          "Duplicate candidates are matched by email and never overwritten",
          "Resumes stay attached to the application in private storage",
        ],
        mockup: "application",
      },
    ],
    faqs: [
      {
        q: "Which resume formats does Wexley support?",
        a: "PDF and Word (.docx). Wexley checks each file's actual contents, not just its extension, before reading it. If a resume can't be read, the candidate is told and can complete the form manually.",
      },
      {
        q: "Does Claude decide which candidates are good?",
        a: "No. Claude extracts information the candidate provided so the candidate can review it. It never scores, ranks or filters candidates, and hiring decisions stay with your team.",
      },
      {
        q: "What happens if the autofill gets something wrong?",
        a: "The candidate fixes it before submitting. Every filled field is visible and editable, and an edited field loses its AI marker, so the submitted application reflects what the candidate confirmed.",
      },
      {
        q: "Can autofill answer my custom application questions?",
        a: "Yes, for questions you mark as answerable from a resume, such as years of experience with a technology. Questions that need the candidate's own words, like “Why this role?”, are always left for the candidate.",
      },
      {
        q: "Is each resume processed more than once?",
        a: "No. Each uploaded resume is parsed at most once, which keeps results consistent and avoids repeat processing of personal data.",
      },
    ],
  },
  {
    slug: "careers-pages",
    name: "Careers pages",
    seoTitle: "Careers Page & Job Board Builder",
    seoDescription:
      "Publish a fast, mobile-friendly careers page in minutes. Every open role gets its own SEO-ready job page with Google for Jobs structured data and a built-in apply form with resume autofill.",
    eyebrow: "Careers pages",
    headline: "A careers page that's live the moment your first job is.",
    lead:
      "Every Wexley workspace gets a hosted careers page that lists your open roles, plus a job page for each one. They're fast on any device, they're structured for search engines, and they carry the resume-autofill apply form.",
    hero: "careers",
    steps: [
      { title: "Create your workspace", body: "Pick your company's URL slug. Your careers page exists immediately." },
      { title: "Open a role", body: "Write the description, set location, work type and salary range, and choose your questions." },
      { title: "Publish", body: "Set the job to open. It appears on your careers page and gets its own shareable link." },
      { title: "Share anywhere", body: "Post the link on LinkedIn, in your newsletter or on job boards. Applicants land on a page built to convert." },
    ],
    benefits: [
      {
        title: "Google for Jobs ready",
        body: "Each job page includes JobPosting structured data (title, location, remote status, employment type and salary) so search engines can feature it.",
      },
      {
        title: "Fast by default",
        body: "Pages are pre-rendered and stream in job details, so candidates on slow mobile connections see content right away.",
      },
      {
        title: "Salary transparency",
        body: "Show salary ranges in any currency, formatted the way candidates expect. Pay transparency laws keep spreading, and you'll be ready.",
      },
      {
        title: "Apply on the same page",
        body: "No redirect to a separate portal and no account to create. Candidates read the role and apply right there.",
      },
      {
        title: "Only open roles, always",
        body: "Draft, closed and archived jobs never appear publicly. When you close a role, it's gone from the page.",
      },
      {
        title: "Your brand",
        body: "Your company name and your roles in a clean layout. Custom domains and branding are on the roadmap for Growth and Enterprise.",
      },
    ],
    sections: [
      {
        eyebrow: "Search visibility",
        title: "Show up where candidates search",
        body: "Many job searches now start in Google. Wexley's job pages have clean URLs, real titles and descriptions, and structured data out of the box, with no plugin or SEO agency needed.",
        points: [
          "Readable URLs like /jobs/your-company/senior-designer",
          "Per-role page titles and meta descriptions",
          "JobPosting schema with salary and remote details",
        ],
        mockup: "careers",
      },
      {
        eyebrow: "Conversion",
        title: "From job page to submitted application in one visit",
        body: "Every extra click loses applicants. Wexley keeps the description and the application on one page, and resume autofill takes care of the tedious part.",
        points: [
          "Apply form sits directly under the description",
          "Mobile-first layout and input types",
          "Custom questions per job",
        ],
        mockup: "autofill",
      },
    ],
    faqs: [
      {
        q: "Do I need a developer to set up a careers page?",
        a: "No. Your careers page is created with your workspace and updates automatically whenever you open or close a role.",
      },
      {
        q: "Will my jobs appear in Google for Jobs?",
        a: "Wexley adds the JobPosting structured data that Google reads. Google decides what it displays, but correctly structured job pages are the requirement for being eligible.",
      },
      {
        q: "Can I link to individual jobs?",
        a: "Yes. Every role has its own permanent URL you can share on social media, job boards or in referrals.",
      },
      {
        q: "Can I use my own domain?",
        a: "Custom domains are planned for Growth and Enterprise workspaces. Until then, your careers page lives at wexleyhq.com/jobs/your-company.",
      },
    ],
  },
  {
    slug: "pipeline",
    name: "Pipeline & stages",
    seoTitle: "Candidate Pipeline Management",
    seoDescription:
      "Track every candidate from application to offer. Wexley gives each job a ready-made hiring pipeline (Applied, Screen, Interview, Offer, Hired) with a full audit trail and a single candidate record across roles.",
    eyebrow: "Pipeline & stages",
    headline: "Every candidate, every stage, one clear view.",
    lead:
      "Each job starts with a proven pipeline: Applied, Screen, Interview, Offer, Hired and Rejected. Move candidates forward, see where each role is stuck, and keep a complete history of every decision.",
    hero: "pipeline",
    steps: [
      { title: "Applications arrive", body: "New applications land in the first stage automatically, complete and ready to review." },
      { title: "Screen", body: "Review the application and resume side by side, then advance or decline." },
      { title: "Interview", body: "Schedule interviews and collect structured scorecards from each interviewer." },
      { title: "Decide", body: "Make the offer, mark the hire, and the full history stays with the candidate." },
    ],
    benefits: [
      {
        title: "Ready on day one",
        body: "New jobs get a default pipeline automatically, so you don't have to design a process before you can start hiring.",
      },
      {
        title: "One candidate record",
        body: "A person who applies to three roles is one candidate with three applications, matched by email and never duplicated.",
      },
      {
        title: "Audit trail",
        body: "Every application records events as they happen, so you can always answer “who moved this, and when?”",
      },
      {
        title: "Notes in context",
        body: "Team notes live on the candidate and application, not in DMs and email threads.",
      },
      {
        title: "Built for many roles",
        body: "Run dozens of open jobs at once. Each one has its own pipeline and its own view.",
      },
      {
        title: "Clear outcomes",
        body: "Hired and Rejected are real end stages, so reporting on outcomes is simple and accurate.",
      },
    ],
    sections: [
      {
        eyebrow: "Visibility",
        title: "See where every role stands at a glance",
        body: "Counts per stage show you where candidates pile up, whether that's too many unscreened applicants or interviews waiting on feedback, so you can unblock it before candidates go elsewhere.",
        points: [
          "Per-job board with stage counts",
          "Flags for new applicants and overdue feedback",
          "Default stages you can build on",
        ],
        mockup: "pipeline",
      },
      {
        eyebrow: "Data quality",
        title: "Applications that arrive complete",
        body: "Because candidates review autofilled applications before submitting, your pipeline is full of structured, accurate data instead of half-finished forms.",
        points: [
          "Contact details and links on every application",
          "Answers to your custom questions",
          "The original resume, stored privately",
        ],
        mockup: "application",
      },
    ],
    faqs: [
      {
        q: "Can I customize the pipeline stages?",
        a: "Every job starts with Applied, Screen, Interview, Offer, Hired and Rejected. Stages are stored per job, so each role's process can be adjusted to fit how your team hires.",
      },
      {
        q: "What happens when someone applies to more than one job?",
        a: "Wexley matches them to the existing candidate record by email and adds a new application. Existing candidate data is never overwritten by a new submission.",
      },
      {
        q: "Is there a history of changes?",
        a: "Yes. Applications keep an event log, starting with submission, so you have a record of how each candidate moved through the process.",
      },
    ],
  },
  {
    slug: "interviews",
    name: "Interviews & scorecards",
    seoTitle: "Structured Interviews & Interview Scorecards",
    seoDescription:
      "Run structured interviews with consistent scorecards. Wexley gives interviewers access to just the candidates they're meeting, collects evidence-based feedback and keeps hiring decisions fair.",
    eyebrow: "Interviews & scorecards",
    headline: "Structured feedback that makes decisions faster and fairer.",
    lead:
      "Give every interviewer a clear scorecard, collect independent feedback before the debrief, and make the call based on evidence. Interviewers see only the candidates they're meeting, nothing more.",
    hero: "scorecard",
    steps: [
      { title: "Plan", body: "Decide what each interview assesses so interviewers aren't all asking the same questions." },
      { title: "Assign", body: "Add interviewers to the interview. They get access to that candidate's application, and only that." },
      { title: "Score", body: "Each interviewer rates the criteria and writes the evidence behind their rating, independently." },
      { title: "Decide", body: "The debrief starts from the written scorecards rather than from whoever speaks first." },
    ],
    benefits: [
      {
        title: "Least-privilege by design",
        body: "The interviewer role sees only applications they're assigned to through an interview, enforced in the database.",
      },
      {
        title: "Independent feedback",
        body: "Scorecards are written before discussion, which reduces anchoring and groupthink in debriefs.",
      },
      {
        title: "Evidence, not vibes",
        body: "Prompting for specific evidence keeps feedback about the work and makes decisions easier to defend.",
      },
      {
        title: "Faster debriefs",
        body: "When everyone arrives with written feedback, debriefs take minutes, not hours.",
      },
      {
        title: "Hiring manager visibility",
        body: "Hiring managers see the whole picture for their roles without chasing interviewers on Slack.",
      },
      {
        title: "Consistent across roles",
        body: "The same structure for every candidate on a role is the foundation of fair, comparable hiring.",
      },
    ],
    sections: [
      {
        eyebrow: "Structured hiring",
        title: "Consistent criteria for every candidate",
        body: "Structured interviews, with the same criteria and the same scale for everyone, are among the most reliable predictors of job performance. Wexley makes them the default, not extra admin.",
        points: [
          "Per-criterion ratings on a clear scale",
          "Written evidence for each rating",
          "Overall recommendation, captured separately",
        ],
        mockup: "scorecard",
      },
      {
        eyebrow: "Access control",
        title: "Interviewers see what they need, and nothing else",
        body: "Candidate data is sensitive. Wexley's roles are enforced with row-level security in the database itself, so an interviewer can't browse the candidate pool even through the API.",
        points: [
          "Five roles: owner, admin, recruiter, hiring manager, interviewer",
          "Interviewer access scoped to assigned interviews",
          "Every org's data isolated from every other org",
        ],
        mockup: "permissions",
      },
    ],
    faqs: [
      {
        q: "What can an interviewer see?",
        a: "Only the applications they're assigned to through an interview. They can't browse other candidates, other jobs or organization settings. This is enforced in the database, not just hidden in the interface.",
      },
      {
        q: "Why use structured interviews?",
        a: "Asking every candidate for a role to be assessed on the same criteria makes outcomes more predictive and fairer, and makes it easier to explain hiring decisions.",
      },
      {
        q: "Does AI write or summarize interview feedback?",
        a: "Scorecards are always written by your interviewers. If you turn someone down after interviewing them, AI can help you draft a short note to them from the points you choose. You edit and approve it before it's sent, and the candidate is told AI helped. AI never scores or ranks candidates.",
      },
    ],
  },
];

export function getFeature(slug: string) {
  return features.find((f) => f.slug === slug);
}
