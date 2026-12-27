import Link from "next/link";
import { ApplicationMock } from "@/components/marketing/mockups";
import { Stage } from "@/components/marketing/mockup";
import { Breadcrumbs, Container, CtaBand, FaqList, JsonLd, SectionHeading } from "@/components/marketing/ui";
import { breadcrumbLd, faqLd, pageMetadata, type Faq } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "Responsible AI in Hiring: Our Principles",
  description:
    "How Wexley uses AI in recruiting: Claude reads resumes so candidates don't have to retype them, and helps teams write feedback. It never scores, ranks or rejects candidates, and people check everything it produces.",
  path: "/responsible-ai",
});

const trail = [{ name: "Responsible AI", path: "/responsible-ai" }];

const principles = [
  {
    n: "01",
    title: "AI assists people. It never judges them.",
    body: "Claude has two jobs in Wexley: reading a resume so the candidate doesn't have to retype it, and drafting feedback for someone your team has interviewed and decided not to hire. It doesn't score, rank, filter, summarize fit or recommend rejections. Every advance and reject decision is made by a person on your team.",
  },
  {
    n: "02",
    title: "The candidate sees everything the AI did.",
    body: "Every field Claude fills carries a “From your resume” badge, and the candidate is asked to review before submitting. Nothing is submitted on a candidate's behalf without them seeing it. If AI helped draft their feedback, the email says so.",
  },
  {
    n: "03",
    title: "A person always has the final word.",
    body: "Autofill only fills empty fields, so it never overwrites what a candidate typed. Any field can be edited, and editing removes the AI marker, because the answer is now theirs. A feedback draft can't be sent until someone on the hiring team has read it and approved it.",
  },
  {
    n: "04",
    title: "Recruiters see where every answer came from.",
    body: "Applications record which fields the candidate kept from the resume. Your team can tell AI-extracted data from candidate-written answers, and you can measure how accurate extraction really is.",
  },
  {
    n: "05",
    title: "Resumes are data, not instructions.",
    body: "Documents can contain hidden text designed to manipulate AI systems. Wexley instructs Claude to treat resume content strictly as data to extract from, and constrains the output to a fixed schema of fields.",
  },
  {
    n: "06",
    title: "Minimal processing.",
    body: "Each resume is parsed at most once, only to fill the application it was uploaded for. Questions that need the candidate's own voice, like “Why this role?”, are always left to the candidate. To draft feedback, Claude gets the job title, the areas your team picked and what they typed. It doesn't get the candidate's name, resume or scorecards.",
  },
];

const faqs: Faq[] = [
  {
    q: "Which AI model does Wexley use?",
    a: "Wexley uses Anthropic's Claude to read resumes and extract application fields, and to draft interview feedback for a person to approve.",
  },
  {
    q: "Is Wexley an automated employment decision tool?",
    a: "Wexley's AI doesn't score, rank, classify or make recommendations about candidates. It extracts information the candidate supplied so they can review it, and drafts feedback after your team has made its decision. Your obligations depend on your jurisdiction and how you use any tool, so check with your counsel, but Wexley is designed to keep decisions with people.",
  },
  {
    q: "Can candidates apply without AI?",
    a: "Yes. Candidates can fill the form manually, and if a resume can't be read, they're told and can continue normally.",
  },
  {
    q: "Will Wexley add AI scoring in the future?",
    a: "No. Ranking people with opaque models creates real risks of unfairness. We'll keep building AI that removes busywork, and every AI feature will follow these principles.",
  },
];

export default function ResponsibleAiPage() {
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
              eyebrow="Responsible AI"
              title="AI that does the typing. People who make the decisions."
              lead="Hiring decisions shape people's lives. So we've drawn a clear line: in Wexley, AI removes busywork for candidates and recruiters, and it never evaluates people."
              className="mt-8"
            />
          </div>
          <Stage>
            <ApplicationMock />
          </Stage>
        </Container>
      </section>

      <section className="border-t border-stone-200 bg-white py-24 sm:py-32">
        <Container>
          <SectionHeading eyebrow="Our principles" title="Six commitments that shape every AI feature" />
          <div className="mt-16 grid gap-px overflow-hidden rounded-2xl bg-stone-200 ring-1 ring-stone-200 md:grid-cols-2 lg:grid-cols-3">
            {principles.map((p) => (
              <div key={p.n} className="bg-white p-8">
                <span className="font-mono text-sm text-brand-600">{p.n}</span>
                <h3 className="mt-4 text-lg font-semibold text-stone-950">{p.title}</h3>
                <p className="mt-3 leading-7 text-stone-600">{p.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-24">
        <Container className="max-w-3xl">
          <div className="rounded-2xl bg-stone-950 p-8 text-stone-300 sm:p-10">
            <p className="text-sm font-semibold text-brand-300">In plain terms</p>
            <div className="mt-6 grid gap-8 sm:grid-cols-2">
              <div>
                <p className="font-semibold text-white">Claude in Wexley does</p>
                <ul className="mt-3 space-y-2 text-sm">
                  <li>✓ Read resumes (PDF and Word)</li>
                  <li>✓ Pre-fill contact details and links</li>
                  <li>✓ Pre-fill custom questions you mark as resume-answerable</li>
                  <li>✓ Draft interview feedback for your team to edit and approve</li>
                </ul>
              </div>
              <div>
                <p className="font-semibold text-white">Claude in Wexley never</p>
                <ul className="mt-3 space-y-2 text-sm">
                  <li>✕ Scores or ranks candidates</li>
                  <li>✕ Filters or rejects applications</li>
                  <li>✕ Sends anything a person hasn&apos;t approved</li>
                  <li>✕ Writes candidates&apos; personal answers for them</li>
                </ul>
              </div>
            </div>
          </div>
          <p className="mt-8 text-center text-stone-600">
            Evaluating AI features in your hiring stack?{" "}
            <Link href="/guides/responsible-ai-in-hiring" className="font-medium text-brand-700 hover:text-brand-800">
              Read our responsible-AI checklist for recruiting teams
            </Link>
            .
          </p>
        </Container>
      </section>

      <section className="pb-24 sm:pb-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <SectionHeading eyebrow="FAQ" title="AI questions" />
          <FaqList faqs={faqs} />
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
