export type GuideBlock =
  | { type: "p"; text: string }
  | { type: "h2"; text: string; id: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "cta" };

export type Guide = {
  slug: string;
  title: string;
  description: string;
  category: string;
  readingMinutes: number;
  published: string;
  updated: string;
  body: GuideBlock[];
};

export const guides: Guide[] = [
  {
    slug: "reduce-job-application-drop-off",
    title: "How to Reduce Job Application Drop-Off: 9 Fixes That Work",
    description:
      "Why candidates abandon job applications, and nine practical changes to your careers page and application form that get more qualified people to hit submit.",
    category: "Candidate experience",
    readingMinutes: 8,
    published: "2026-12-10",
    updated: "2026-12-10",
    body: [
      {
        type: "p",
        text: "Most hiring teams spend their energy on sourcing: more job board spend, more outreach, more referrals. But a lot of good candidates are lost after they've already decided to apply. They click “Apply”, see a long form, and leave. Fixing that leak is usually the cheapest way to grow your applicant pool.",
      },
      { type: "h2", text: "Why candidates abandon applications", id: "why" },
      {
        type: "p",
        text: "Application drop-off almost always comes down to effort versus confidence. Candidates weigh how much work the form will take against how likely it is to lead anywhere. The most common causes are:",
      },
      {
        type: "ul",
        items: [
          "**Retyping the resume.** Asking for work history field by field after the candidate has just uploaded a resume is the most-cited frustration in candidate surveys.",
          "**Forced account creation.** A password and email verification step before the candidate even sees the questions.",
          "**Too many questions up front.** Questions that matter only at the offer stage, asked of every applicant.",
          "**Poor mobile experience.** Tiny inputs, file uploads that don't work from a phone, and pages that reload and lose progress.",
          "**Uncertainty.** No salary range, a vague description, or no idea what happens after submitting.",
        ],
      },
      { type: "h2", text: "9 fixes, in order of impact", id: "fixes" },
      { type: "h3", text: "1. Let the resume fill in the form" },
      {
        type: "p",
        text: "If you collect a resume, don't make the candidate type it out again. Modern resume autofill reads the document and fills in contact details, links and simple screening answers, and the candidate reviews them. The key is transparency: mark which fields were filled automatically and never overwrite something the candidate typed.",
      },
      { type: "h3", text: "2. Remove account creation" },
      {
        type: "p",
        text: "Candidates should be able to apply with an email address. If you need them to come back later, send a link. A login wall at the top of the funnel filters for patience, not talent.",
      },
      { type: "h3", text: "3. Cut every question you don't use to decide" },
      {
        type: "p",
        text: "For each question, ask: “Would the answer change whether we advance this person?” If not, move it to a later stage or remove it. Work-authorization or location questions are worth keeping. Questions about references and date of birth (which is often unlawful to ask) are not.",
      },
      { type: "h3", text: "4. Put the form on the job page" },
      {
        type: "p",
        text: "Every redirect, especially to a different domain with a different design, costs applicants. Keep the description and the application on the same page so candidates can scroll up to re-read the role while they answer.",
      },
      { type: "h3", text: "5. Design for phones first" },
      {
        type: "p",
        text: "Use the right input types (email, tel, url) so the right keyboard appears, make tap targets large, and make sure file upload works from cloud storage on iOS and Android.",
      },
      { type: "h3", text: "6. Show the salary range" },
      {
        type: "p",
        text: "Pay transparency is now required in a growing number of places, and candidates are more likely to apply when they know a role fits their expectations. It also filters out mismatches before anyone spends time on an interview.",
      },
      { type: "h3", text: "7. Say what happens next" },
      {
        type: "p",
        text: "A single sentence like “We review every application and reply within five business days” makes applying feel less like shouting into the void.",
      },
      { type: "h3", text: "8. Make your job pages fast" },
      {
        type: "p",
        text: "Slow pages lose people before the form even loads. Pre-rendered job pages that show content immediately help most on mobile networks.",
      },
      { type: "h3", text: "9. Measure it" },
      {
        type: "p",
        text: "Track three numbers per job: page views, application starts and submissions. The gap between starts and submissions is your form's drop-off rate. Change one thing at a time and watch that rate.",
      },
      { type: "cta" },
      { type: "h2", text: "A simple application drop-off checklist", id: "checklist" },
      {
        type: "ol",
        items: [
          "Resume upload fills the form, and the candidate reviews the filled fields",
          "No account required to apply",
          "Fewer than 10 required fields",
          "Application on the same page as the job description",
          "Tested end-to-end on a phone, including file upload",
          "Salary range listed",
          "Clear next steps after submission",
          "Starts and submissions tracked per job",
        ],
      },
      {
        type: "p",
        text: "None of these changes require more sourcing budget. They simply stop losing the candidates you've already earned.",
      },
    ],
  },
  {
    slug: "structured-interviews-guide",
    title: "Structured Interviews: A Practical Guide (With a Scorecard Template)",
    description:
      "What structured interviews are, why they predict job performance better than unstructured conversations, and a step-by-step way to roll them out with interview scorecards.",
    category: "Interviewing",
    readingMinutes: 9,
    published: "2026-12-10",
    updated: "2026-12-10",
    body: [
      {
        type: "p",
        text: "A structured interview assesses every candidate for a role on the same criteria, with the same core questions and the same rating scale. It sounds bureaucratic, but in practice it makes interviews shorter, decisions faster and outcomes fairer. Decades of research in industrial-organizational psychology consistently rank structured interviews among the better predictors of job performance, and well ahead of unstructured conversations.",
      },
      { type: "h2", text: "Structured vs. unstructured interviews", id: "vs" },
      {
        type: "p",
        text: "In an unstructured interview, each interviewer asks whatever comes to mind and forms an overall impression. That impression is heavily shaped by rapport, first impressions and similarity to the interviewer. None of those predicts how someone will do the job.",
      },
      {
        type: "p",
        text: "A structured interview replaces the overall impression with evidence against defined criteria. Interviewers can still be warm and conversational. The structure lives in what they're assessing and how they record it.",
      },
      { type: "h2", text: "How to roll out structured interviews in 5 steps", id: "steps" },
      { type: "h3", text: "1. Define 4–6 criteria for the role" },
      {
        type: "p",
        text: "Start from what the person will actually do in their first year. For a platform engineer that might be system design, debugging and operations, communication, and collaboration. Avoid vague traits like “culture fit”, and write down what good looks like for each criterion.",
      },
      { type: "h3", text: "2. Assign criteria to interviews" },
      {
        type: "p",
        text: "Each interview in the loop should own one or two criteria. This prevents five interviewers all asking about the same project, and it means every criterion is assessed by someone.",
      },
      { type: "h3", text: "3. Write the core questions" },
      {
        type: "p",
        text: "Use behavioral questions (“Tell me about a time you…”) and situational questions (“How would you approach…”). Ask every candidate the same core questions, then follow up freely.",
      },
      { type: "h3", text: "4. Use a consistent rating scale with anchors" },
      {
        type: "p",
        text: "A four-point scale avoids the comfortable middle. Write a one-line anchor for each point so “3” means the same thing to every interviewer.",
      },
      { type: "h3", text: "5. Collect scorecards before the debrief" },
      {
        type: "p",
        text: "Interviewers submit their scorecard independently before they talk to each other. Otherwise the most senior or most confident person anchors everyone else.",
      },
      { type: "cta" },
      { type: "h2", text: "Interview scorecard template", id: "template" },
      { type: "p", text: "Copy this structure for each interview in your loop:" },
      {
        type: "ul",
        items: [
          "**Candidate, role, interview name, interviewer**",
          "**Criteria (1–2 per interview):** rating from 1 (strong no) to 4 (strong yes)",
          "**Evidence for each rating:** what the candidate said or did, written as specifically as possible",
          "**Concerns or open questions** for later interviewers to probe",
          "**Overall recommendation:** strong no, no, yes or strong yes, submitted before the debrief",
        ],
      },
      { type: "quote", text: "A rating without evidence is just an opinion. Make the evidence field required." },
      { type: "h2", text: "Common mistakes", id: "mistakes" },
      {
        type: "ul",
        items: [
          "**Too many criteria.** More than six and interviewers start skimming. Focus on what actually separates good hires.",
          "**Skipping calibration.** Run a short session where interviewers rate the same sample answer, then discuss the differences.",
          "**Late feedback.** Set an expectation that scorecards are in within 24 hours, while memory is fresh.",
          "**Letting structure kill warmth.** Structure is about consistency, not interrogation. Candidates should still enjoy the conversation.",
        ],
      },
      {
        type: "p",
        text: "Structured interviewing is a habit more than a tool. But the right tool makes the habit easy: scorecards attached to each interview, and interviewers who can see only the candidates they're meeting.",
      },
    ],
  },
  {
    slug: "responsible-ai-in-hiring",
    title: "Using AI in Hiring Responsibly: A Checklist for Recruiting Teams",
    description:
      "Where AI helps in recruiting, where it creates risk, and a practical checklist for evaluating AI features in your applicant tracking system.",
    category: "AI & compliance",
    readingMinutes: 7,
    published: "2026-12-10",
    updated: "2026-12-10",
    body: [
      {
        type: "p",
        text: "AI is now in almost every recruiting tool. Some uses save hours with little risk, while others make or shape decisions about people's livelihoods in ways that are hard to see and hard to audit. Regulators have noticed: rules on automated employment decision tools, AI risk classifications and candidate notice requirements keep expanding. Here's a practical way to tell the difference.",
      },
      { type: "h2", text: "Low-risk vs. high-risk uses of AI in recruiting", id: "risk" },
      {
        type: "p",
        text: "The most useful question to ask is: **does the AI help a person do a task, or does it make a judgment about a candidate?**",
      },
      {
        type: "ul",
        items: [
          "**Generally lower risk:** extracting information a candidate provided so they can review it, drafting job descriptions for a human to edit, scheduling, and summarizing documents for a person who also has the source.",
          "**Higher risk:** scoring, ranking or filtering candidates, predicting “fit” or performance, analyzing video or voice, and automatically rejecting applicants.",
        ],
      },
      {
        type: "p",
        text: "Higher-risk uses aren't automatically off-limits, but they need bias audits, candidate notice, human review and documentation that many teams aren't set up to provide.",
      },
      { type: "h2", text: "The checklist", id: "checklist" },
      { type: "h3", text: "Transparency" },
      {
        type: "ul",
        items: [
          "Do candidates know when AI has processed their information?",
          "Can candidates see and correct what the AI produced before it's used?",
          "Can your team see which data came from AI and which came from a person?",
        ],
      },
      { type: "h3", text: "Decision-making" },
      {
        type: "ul",
        items: [
          "Does the AI score, rank or filter candidates? If so, has it been audited for adverse impact?",
          "Is a human making, and accountable for, every advance and reject decision?",
        ],
      },
      { type: "h3", text: "Security and data handling" },
      {
        type: "ul",
        items: [
          "Is resume content treated as untrusted input, so that it's resistant to prompt injection (instructions hidden in a resume)?",
          "Are documents stored privately, with access limited by role?",
          "Is each document processed only as often as it needs to be?",
          "Does the vendor's AI provider train on your candidates' data?",
        ],
      },
      { type: "cta" },
      { type: "h2", text: "How Wexley applies these principles", id: "wexley" },
      {
        type: "p",
        text: "Wexley uses Claude for two jobs: reading a resume so the candidate doesn't have to retype it, and drafting interview feedback that a person approves after the team has decided. Every AI-filled field is marked and editable by the candidate, and Wexley records which fields they kept. Resume text is treated as untrusted data, never as instructions. Claude never scores, ranks or filters candidates. Those decisions belong to your team.",
      },
      {
        type: "p",
        text: "Whatever tools you use, the principle holds: AI should remove busywork for candidates and recruiters, and people should make decisions about people.",
      },
    ],
  },
];

export function getGuide(slug: string) {
  return guides.find((g) => g.slug === slug);
}
