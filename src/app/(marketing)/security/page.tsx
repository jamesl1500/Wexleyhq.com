import { PermissionsMock } from "@/components/marketing/mockups";
import { Stage } from "@/components/marketing/mockup";
import {
  Breadcrumbs,
  CheckList,
  Container,
  CtaBand,
  FaqList,
  JsonLd,
  SectionHeading,
} from "@/components/marketing/ui";
import { breadcrumbLd, faqLd, pageMetadata, type Faq } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "Security & Data Protection",
  description:
    "How Wexley protects candidate data: database-enforced tenant isolation with Postgres row-level security, role-based access, private resume storage with signed URLs, and AI handling that treats resumes as untrusted input.",
  path: "/security",
});

const trail = [{ name: "Security", path: "/security" }];

const pillars = [
  {
    title: "Tenant isolation in the database",
    body: "Every tenant-owned row carries its organization ID, and child records use composite foreign keys, so a record can never point at another organization's data. Isolation doesn't depend on application code remembering to filter.",
    points: [
      "Row-level security enabled on every table",
      "Composite (parent, org) foreign keys",
      "No direct table access for anonymous users",
    ],
  },
  {
    title: "Role-based, least-privilege access",
    body: "Five roles map to how hiring teams work. Interviewers can only reach the applications they're assigned to through an interview. These rules are enforced by Postgres policies, so they hold even for direct API access.",
    points: [
      "Owner, admin, recruiter, hiring manager, interviewer",
      "Interviewer access scoped to assigned interviews",
      "Access helpers live in a private schema that isn't exposed through the API",
    ],
  },
  {
    title: "Private resume storage",
    body: "Resumes are uploaded straight from the candidate's browser to a private storage bucket through a one-time signed URL. Files are organized by organization and are never publicly accessible.",
    points: [
      "Private bucket with per-org paths",
      "One-time signed upload URLs",
      "File type verified from contents, not the extension",
    ],
  },
  {
    title: "Careful public surfaces",
    body: "Careers pages and the apply flow run server-side and select explicit, publishable columns only. Draft and closed jobs are never exposed, and applications are written in a single database transaction.",
    points: [
      "Server-side reads with explicit column lists",
      "Atomic application submission with audit event",
      "Existing candidate records are never overwritten by a new submission",
    ],
  },
  {
    title: "AI that treats resumes as data",
    body: "Resume text is untrusted input. Wexley's instructions to Claude treat it strictly as data to extract from, which resists prompt-injection attempts hidden in documents. Output is constrained to a strict schema.",
    points: [
      "Prompt-injection-resistant system prompt",
      "Schema-constrained structured output",
      "Each resume parsed at most once",
    ],
  },
  {
    title: "Session security",
    body: "Signed-in sessions are validated on the server on every request by verifying the token's claims, not just reading the session cookie, and the recruiter app is only reachable when signed in.",
    points: ["Server-side JWT claim validation", "Protected recruiter routes", "Secret keys never sent to the browser"],
  },
];

const faqs: Faq[] = [
  {
    q: "Where is candidate data stored?",
    a: "In a managed Postgres database and private object storage provided by Supabase. Each organization's records are isolated by row-level security policies.",
  },
  {
    q: "Does Claude train on our candidates' resumes?",
    a: "Wexley sends resumes to Anthropic's Claude API only to extract application fields. Under Anthropic's commercial terms, API inputs and outputs aren't used to train models by default.",
  },
  {
    q: "Can we get a security review or a DPA?",
    a: "Yes. Enterprise customers get a security review and a data processing agreement. Book a demo and we'll start the process.",
  },
  {
    q: "What happens to resumes from abandoned applications?",
    a: "A daily job deletes resumes that were uploaded more than 24 hours ago but never submitted, along with their files.",
  },
  {
    q: "How is candidate data deleted?",
    a: "Admins can erase a candidate, which removes their details, resume, answers, notes, interviews and emails. Owners can erase a whole workspace. Candidates can ask a company to delete their data from the candidate portal, and anyone can delete their own account.",
  },
];

export default function SecurityPage() {
  return (
    <>
      <JsonLd data={[breadcrumbLd(trail), faqLd(faqs)]} />
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[32rem] bg-[radial-gradient(55%_60%_at_30%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="grid items-center gap-14 pt-10 pb-20 lg:grid-cols-2">
          <div>
            <Breadcrumbs trail={trail} />
            <SectionHeading
              as="h1"
              eyebrow="Security"
              title="Candidate data, protected by design."
              lead="Resumes and applications are some of the most personal data a company handles. Wexley isolates every organization at the database level, limits each person to what their role needs, and keeps documents private."
              className="mt-8"
            />
          </div>
          <Stage>
            <PermissionsMock />
          </Stage>
        </Container>
      </section>

      <section className="border-t border-stone-200 bg-white py-24">
        <Container className="grid gap-x-12 gap-y-16 md:grid-cols-2">
          {pillars.map((p) => (
            <div key={p.title}>
              <h2 className="text-xl font-semibold text-stone-950">{p.title}</h2>
              <p className="mt-3 leading-7 text-stone-600">{p.body}</p>
              <CheckList items={p.points} className="mt-5 text-sm" />
            </div>
          ))}
        </Container>
      </section>

      <section className="py-24 sm:py-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <SectionHeading eyebrow="FAQ" title="Security questions" />
          <FaqList faqs={faqs} />
        </Container>
      </section>

      <CtaBand
        title="Need a security review?"
        lead="Enterprise plans include a security review and a data processing agreement. Tell us what your team needs."
        primary={{ href: "/demo?plan=enterprise", label: "Talk to us" }}
        secondary={{ href: "/responsible-ai", label: "Our AI principles" }}
      />
    </>
  );
}
