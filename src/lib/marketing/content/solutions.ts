import type { Faq } from "../seo";
import type { MockupKey } from "./features";

export type SolutionPage = {
  slug: string;
  name: string;
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  headline: string;
  lead: string;
  hero: MockupKey;
  pains: { title: string; body: string }[];
  outcomes: { title: string; body: string; points: string[]; mockup: MockupKey }[];
  recommendedPlan: "starter" | "essentials" | "growth" | "enterprise";
  faqs: Faq[];
};

export const solutions: SolutionPage[] = [
  {
    slug: "startups",
    name: "Startups",
    seoTitle: "Applicant Tracking System for Startups",
    seoDescription:
      "The ATS for startups hiring their first 5 to 50 people. Publish a careers page in minutes, let candidates apply with their resume, and run a real hiring process without a recruiting team.",
    eyebrow: "For startups",
    headline: "Your first ATS, ready in an afternoon.",
    lead:
      "When founders and engineers are doing the recruiting, every hour counts. Wexley gives you a careers page, a pipeline and a strong first impression on candidates without a setup project or a recruiting ops hire.",
    hero: "careers",
    pains: [
      {
        title: "Applicants scattered everywhere",
        body: "Resumes in email, a spreadsheet nobody updates, DMs on LinkedIn. Good candidates slip through the cracks.",
      },
      {
        title: "No time for admin",
        body: "Founders hiring alongside building the product can't babysit a complex enterprise ATS.",
      },
      {
        title: "Competing for talent with bigger brands",
        body: "Your application experience is often a candidate's first interaction with your company. A clunky form costs you people.",
      },
    ],
    outcomes: [
      {
        title: "Live in minutes, not weeks",
        body: "Create a workspace, open a role and share the link. Default stages mean you can start hiring before you've designed a process.",
        points: ["Hosted careers page", "Default pipeline for every job", "No implementation fee"],
        mockup: "careers",
      },
      {
        title: "An application experience that sells the company",
        body: "Candidates upload a resume and review a finished application in a minute or two. It's a small detail that signals a team that respects their time.",
        points: ["Resume autofill with Claude", "Mobile-friendly apply form", "No candidate account required"],
        mockup: "autofill",
      },
      {
        title: "Process that grows with you",
        body: "Bring in interviewers with scoped access and structured scorecards from your very first hire, so good habits are in place before you scale.",
        points: ["Interviewer role with least-privilege access", "Structured scorecards", "One candidate record across roles"],
        mockup: "scorecard",
      },
    ],
    recommendedPlan: "starter",
    faqs: [
      {
        q: "Is Wexley free for startups?",
        a: "The Starter plan is free for your first open role, with resume autofill and a careers page included. Move to Essentials when you have a few roles open, or Growth when you need unlimited jobs and seats.",
      },
      {
        q: "How long does setup take?",
        a: "Most teams publish their first job in under 30 minutes. There's no implementation project and nothing to install.",
      },
      {
        q: "Can I move from spreadsheets to Wexley?",
        a: "Yes. Start new roles in Wexley right away. If you want help bringing over active candidates, book a demo and we'll walk you through it.",
      },
    ],
  },
  {
    slug: "growing-teams",
    name: "Growing teams",
    seoTitle: "Recruiting Software for Growing Companies",
    seoDescription:
      "Scale hiring across departments with Wexley: role-based access for recruiters, hiring managers and interviewers, structured interviews and a pipeline for every role, all with strict data isolation.",
    eyebrow: "For growing teams",
    headline: "Hire across every team without losing the plot.",
    lead:
      "Once you're hiring in five departments at once, process matters. Wexley gives recruiters, hiring managers and interviewers the right access, gives every role the same structure, and gives you one place to see it all.",
    hero: "pipeline",
    pains: [
      {
        title: "Inconsistent process across teams",
        body: "Every hiring manager runs interviews differently, which makes candidates impossible to compare and decisions hard to defend.",
      },
      {
        title: "Too much access, or too little",
        body: "Either everyone can see every candidate, or hiring managers are constantly asking recruiters for updates.",
      },
      {
        title: "Feedback that arrives late",
        body: "Interviews happen, but scorecards trickle in days later and great candidates accept other offers.",
      },
    ],
    outcomes: [
      {
        title: "The right access for every role",
        body: "Owners, admins, recruiters, hiring managers and interviewers each get the access their job requires, enforced in the database with row-level security.",
        points: ["Five built-in roles", "Interviewer access scoped to assigned interviews", "Strict isolation between organizations"],
        mockup: "permissions",
      },
      {
        title: "Structure that scales",
        body: "A consistent pipeline and scorecard for every role makes it possible to compare candidates fairly and to coach hiring managers with real data.",
        points: ["Default stages per job", "Per-criterion scorecards with evidence", "Audit trail on every application"],
        mockup: "scorecard",
      },
      {
        title: "Visibility for leadership",
        body: "See every open role and where its candidates stand, and spot the bottlenecks before they cost you hires.",
        points: ["Stage counts per role", "Flags for overdue feedback", "One candidate record across roles"],
        mockup: "pipeline",
      },
    ],
    recommendedPlan: "growth",
    faqs: [
      {
        q: "How do permissions work?",
        a: "Owners, admins, recruiters and hiring managers can see their organization's hiring data. Interviewers see only the applications they're assigned to through an interview. These rules are enforced with Postgres row-level security, so they apply everywhere, including the API.",
      },
      {
        q: "Can different departments run different processes?",
        a: "Pipeline stages belong to each job, so roles can reflect how each team hires while sharing a common structure.",
      },
      {
        q: "Do you offer onboarding?",
        a: "Growth and Enterprise plans include guided onboarding. We'll help you set up roles, permissions and your first jobs.",
      },
    ],
  },
  {
    slug: "high-volume",
    name: "High-volume hiring",
    seoTitle: "High-Volume Hiring Software",
    seoDescription:
      "Handle hundreds of applicants per role. Wexley's resume autofill raises completion rates and delivers structured applications, so recruiters review faster in support, sales, retail and operations hiring.",
    eyebrow: "For high-volume hiring",
    headline: "Hundreds of applicants per role, without the backlog.",
    lead:
      "When a single role draws hundreds of applicants, every second of friction matters on both sides. Wexley makes applying fast for candidates and makes reviewing fast for recruiters, with structured, complete data on every application.",
    hero: "application",
    pains: [
      {
        title: "Mobile applicants abandon long forms",
        body: "Hourly and entry-level candidates often apply from a phone. Retyping a resume into twenty fields on a small screen loses them.",
      },
      {
        title: "Unstructured applications slow review",
        body: "Free-text answers and missing fields mean recruiters open every resume just to find basic information.",
      },
      {
        title: "Duplicates and repeat applicants",
        body: "The same person applies to several locations or roles and ends up as three records.",
      },
    ],
    outcomes: [
      {
        title: "A one-minute mobile application",
        body: "Candidates upload the resume already on their phone and confirm the details. Knockout-style custom questions can be answered from the resume too.",
        points: ["PDF and Word resumes", "Mobile-first form", "Custom questions per job"],
        mockup: "autofill",
      },
      {
        title: "Structured data recruiters can scan",
        body: "Every application arrives with the same fields in the same place, so screening becomes reading a summary instead of digging through a PDF.",
        points: ["Consistent fields on every application", "Original resume always attached", "Field-level AI provenance"],
        mockup: "application",
      },
      {
        title: "One person, one record",
        body: "Repeat applicants are matched by email to a single candidate record with multiple applications, so you see their full history.",
        points: ["Automatic de-duplication", "Never overwrites existing candidate data", "Full application history"],
        mockup: "pipeline",
      },
    ],
    recommendedPlan: "growth",
    faqs: [
      {
        q: "Does Wexley automatically reject candidates?",
        a: "No. Wexley never uses AI to score, rank or reject candidates. Autofill speeds up applying and gives you structured data, and your team makes every decision.",
      },
      {
        q: "How does Wexley handle repeat applicants?",
        a: "Candidates are matched by email. A repeat applicant gets a new application linked to their existing record, and existing candidate details are never overwritten.",
      },
      {
        q: "Is there a limit on applications?",
        a: "Growth and Enterprise plans have no per-application fees. Talk to us about expected volume and we'll make sure your plan fits.",
      },
    ],
  },
];

export function getSolution(slug: string) {
  return solutions.find((s) => s.slug === slug);
}
