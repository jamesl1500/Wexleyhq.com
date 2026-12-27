import Link from "next/link";
import { AutofillDemo } from "@/components/marketing/autofill-demo";
import { Mockup, Stage } from "@/components/marketing/mockup";
import {
  Arrow,
  ButtonLink,
  CheckList,
  Container,
  CtaBand,
  Eyebrow,
  FaqList,
  JsonLd,
  SectionHeading,
} from "@/components/marketing/ui";
import { features } from "@/lib/marketing/content/features";
import { guides } from "@/lib/marketing/content/guides";
import { solutions } from "@/lib/marketing/content/solutions";
import { faqLd, organizationLd, pageMetadata, softwareLd, websiteLd, type Faq } from "@/lib/marketing/seo";
import { site } from "@/lib/marketing/site";

export const metadata = pageMetadata({
  title: "Wexley: The ATS Where Candidates Apply in Seconds",
  absoluteTitle: true,
  description:
    "Wexley is an applicant tracking system with Claude-powered resume autofill. Candidates upload a resume and review a finished application, and you get complete, structured applications. Careers pages, pipelines and scorecards included.",
  path: "/",
});

const faqs: Faq[] = [
  {
    q: "What is Wexley?",
    a: "Wexley is an applicant tracking system (ATS) built around a faster application. Candidates upload their resume, Claude fills in the application, and the candidate reviews it before submitting. Recruiters get complete, structured applications, a hosted careers page, a pipeline for every job and structured interview scorecards.",
  },
  {
    q: "How does resume autofill work?",
    a: "The candidate uploads a PDF or Word resume. Wexley reads it with Claude and fills in only the empty fields: contact details, links and any custom questions you've marked as answerable from a resume. Each filled field is badged “From your resume” and stays fully editable.",
  },
  {
    q: "Does Wexley use AI to screen or rank candidates?",
    a: "No. Claude extracts information the candidate provided, so the candidate can review it, and can help your team draft feedback after you've made a decision. Wexley never uses AI to score, rank, filter or reject candidates. People make hiring decisions.",
  },
  {
    q: "How long does it take to get started?",
    a: "Most teams publish their first job in under 30 minutes. Your careers page is created with your workspace, and every new job gets a default hiring pipeline.",
  },
  {
    q: "Is candidate data secure?",
    a: "Every organization's data is isolated with Postgres row-level security, resumes are stored in private storage and uploaded through one-time signed URLs, and access is scoped by role, so interviewers only see the candidates they're interviewing.",
  },
  {
    q: "How much does Wexley cost?",
    a: "Starter is free for one open role. Growth adds unlimited jobs, team roles and scorecards. Enterprise adds a custom careers domain, a security review and volume pricing. See the pricing page for details.",
  },
];

const proof = [
  { title: "PDF & Word", body: "Resumes in the formats candidates actually have" },
  { title: "Every AI field marked", body: "Candidates see and confirm what was filled" },
  { title: "Zero AI scoring", body: "Claude never ranks or rejects candidates" },
  { title: "Row-level security", body: "Org data isolated in the database itself" },
];

const problems = [
  {
    title: "Candidates quit long forms",
    body: "They've already written a resume. Asking them to retype it field by field is where good applicants give up.",
  },
  {
    title: "Recruiters get half the story",
    body: "Skipped fields and pasted blobs of text mean opening every PDF just to find an email address.",
  },
  {
    title: "AI tools ask you to trust a black box",
    body: "Scores and rankings nobody can explain create risk for you and feel unfair to candidates.",
  },
];

export default function Home() {
  return (
    <>
      <JsonLd data={[organizationLd(), websiteLd(), softwareLd(), faqLd(faqs)]} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-24 -z-10 h-[38rem] bg-[radial-gradient(60%_60%_at_50%_0%,var(--color-brand-100),transparent)]"
        />
        <Container className="grid items-center gap-14 pt-14 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-20 lg:pb-28">
          <div className="animate-fade-up">
            <Link
              href="/product/resume-autofill"
              className="inline-flex items-center gap-2 rounded-md bg-white py-1 pr-3 pl-1 text-sm text-stone-700 ring-1 ring-stone-200 transition hover:ring-brand-300"
            >
              <span className="rounded-sm bg-brand-600 px-1.5 py-0.5 font-mono text-[0.6875rem] tracking-[0.12em] text-white uppercase">New</span>
              Resume autofill, powered by Claude
              <Arrow className="text-stone-400" />
            </Link>
            <h1 className="mt-6 text-5xl leading-[1.04] font-semibold text-balance text-stone-950 lg:text-7xl">
              Hiring that starts with a resume, <em className="font-normal text-brand-600">not a form.</em>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-pretty text-stone-600">
              Wexley is the applicant tracking system where candidates apply in seconds. They upload a resume, Claude
              fills in the application, and they review it before submitting. You get complete applications from more
              of the people you want to hire.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="/demo" size="lg">
                Book a demo
                <Arrow />
              </ButtonLink>
              <ButtonLink href="/signup" variant="secondary" size="lg">
                Start free
              </ButtonLink>
            </div>
            <p className="mt-4 text-sm text-stone-500">Free for your first role · No credit card · Live in 30 minutes</p>
          </div>
          <Stage>
            <AutofillDemo />
          </Stage>
        </Container>
      </section>

      {/* Proof strip */}
      <section aria-label="Highlights" className="border-y border-stone-200 bg-white">
        <Container className="grid grid-cols-2 divide-stone-200 lg:grid-cols-4 lg:divide-x">
          {proof.map((p) => (
            <div key={p.title} className="px-2 py-7 lg:px-8">
              <p className="font-semibold text-stone-950">{p.title}</p>
              <p className="mt-1 text-sm text-stone-500">{p.body}</p>
            </div>
          ))}
        </Container>
      </section>

      {/* Problem */}
      <section className="py-24 sm:py-32">
        <Container>
          <SectionHeading
            eyebrow="The problem"
            title="The application form is where hiring quietly breaks."
            lead="You work hard to get the right people to your job page. Then a twenty-field form sends many of them back to their feed."
          />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {problems.map((p, i) => (
              <div key={p.title} className="rounded-2xl border border-stone-200 bg-white p-7">
                <span className="font-mono text-sm text-brand-600">0{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold text-stone-950">{p.title}</h3>
                <p className="mt-2 leading-7 text-stone-600">{p.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Platform */}
      <section className="bg-white py-24 sm:py-32" aria-labelledby="platform-heading">
        <Container>
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <Eyebrow>The platform</Eyebrow>
              <h2 id="platform-heading" className="font-heading mt-3 text-3xl font-semibold tracking-[-0.02em] text-balance text-stone-950 sm:text-4xl">
                Everything from the first click to the signed offer.
              </h2>
            </div>
            <ButtonLink href="/product" variant="secondary">
              Explore the platform
              <Arrow />
            </ButtonLink>
          </div>

          <div className="mt-20 space-y-28">
            {features.map((f, i) => (
              <div key={f.slug} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
                <div className={i % 2 === 1 ? "lg:order-2" : undefined}>
                  <Eyebrow>{f.eyebrow}</Eyebrow>
                  <h3 className="font-heading mt-3 text-2xl font-semibold tracking-[-0.02em] text-balance text-stone-950 sm:text-3xl">
                    {f.headline}
                  </h3>
                  <p className="mt-4 text-lg leading-8 text-stone-600">{f.sections[0].body}</p>
                  <CheckList items={f.sections[0].points} className="mt-6" />
                  <Link
                    href={`/product/${f.slug}`}
                    className="mt-8 inline-flex items-center gap-1.5 font-medium text-brand-700 hover:text-brand-800"
                  >
                    Learn about {f.name.toLowerCase()}
                    <Arrow />
                  </Link>
                </div>
                <Stage className={i % 2 === 1 ? "lg:order-1" : undefined}>
                  <Mockup kind={i === 0 ? "application" : f.hero} />
                </Stage>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section className="py-24 sm:py-32">
        <Container>
          <SectionHeading
            align="center"
            eyebrow="How it works"
            title="From job post to hire in four steps"
            lead="No implementation project. Open a role this afternoon and review complete applications tonight."
          />
          <ol className="mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[
              { t: "Open a role", b: "Write the description, set salary and location, and add your questions. A pipeline is created automatically." },
              { t: "Share the link", b: "Your job appears on your careers page with structured data for Google for Jobs." },
              { t: "Candidates apply in seconds", b: "They upload a resume, review what Claude filled in, and submit." },
              { t: "Interview and decide", b: "Move candidates through stages and collect structured scorecards from your team." },
            ].map((s, i) => (
              <li key={s.t} className="relative rounded-2xl border border-stone-200 bg-white p-7">
                <span className="flex size-9 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-5 font-semibold text-stone-950">{s.t}</h3>
                <p className="mt-2 text-sm leading-6 text-stone-600">{s.b}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* Responsible AI */}
      <section className="px-4 sm:px-6">
        <div className="relative isolate overflow-hidden rounded-3xl bg-stone-950 py-24 sm:py-28">
          <div aria-hidden="true" className="absolute -right-40 -bottom-40 -z-10 size-[36rem] rounded-full bg-brand-700/30 blur-3xl" />
          <Container className="grid gap-14 lg:grid-cols-2">
            <div>
              <p className="font-mono text-xs tracking-[0.16em] text-brand-300 uppercase">Responsible AI</p>
              <h2 className="font-heading mt-3 text-3xl font-semibold tracking-[-0.02em] text-balance text-white sm:text-4xl">
                AI that does the typing. People who make the decisions.
              </h2>
              <p className="mt-5 text-lg leading-8 text-stone-300">
                Claude reads resumes so candidates don&apos;t have to retype them, and helps you write kinder feedback. It never scores,
                ranks or filters anyone, and every field it touches is visible to the candidate and to you.
              </p>
              <ButtonLink href="/responsible-ai" variant="inverse" className="mt-8">
                Read our AI principles
                <Arrow />
              </ButtonLink>
            </div>
            <dl className="grid gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-2">
              {[
                { t: "Candidate in control", b: "Only empty fields are filled, and every field stays editable." },
                { t: "Visible provenance", b: "You can see which answers came from the resume and which the candidate wrote." },
                { t: "Injection-resistant", b: "Resume text is treated as data, never as instructions to the model." },
                { t: "No black-box scores", b: "No rankings, fit scores or automated rejections. Ever." },
              ].map((x) => (
                <div key={x.t} className="bg-stone-950/80 p-6">
                  <dt className="font-semibold text-white">{x.t}</dt>
                  <dd className="mt-2 text-sm leading-6 text-stone-400">{x.b}</dd>
                </div>
              ))}
            </dl>
          </Container>
        </div>
      </section>

      {/* Solutions */}
      <section className="py-24 sm:py-32">
        <Container>
          <SectionHeading
            eyebrow="Solutions"
            title="Built for how your team hires"
            lead="Whether it's your first hire or your five-hundredth applicant this week, Wexley fits the way you work."
          />
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {solutions.map((s) => (
              <Link
                key={s.slug}
                href={`/solutions/${s.slug}`}
                className="group flex flex-col rounded-2xl border border-stone-200 bg-white p-7 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lg hover:shadow-brand-900/5"
              >
                <p className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">{s.name}</p>
                <h3 className="mt-3 text-xl font-semibold tracking-tight text-stone-950">{s.headline}</h3>
                <p className="mt-3 flex-1 leading-7 text-stone-600">{s.pains[0].body}</p>
                <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-stone-900 group-hover:text-brand-700">
                  See how <Arrow />
                </span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* Security */}
      <section className="border-y border-stone-200 bg-white py-20">
        <Container className="grid items-center gap-10 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <Eyebrow>Security</Eyebrow>
            <h2 className="font-heading mt-3 text-2xl font-semibold tracking-[-0.02em] text-stone-950 sm:text-3xl">
              Candidate data deserves better than a shared spreadsheet.
            </h2>
            <Link href="/security" className="mt-6 inline-flex items-center gap-1.5 font-medium text-brand-700 hover:text-brand-800">
              How we protect your data <Arrow />
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { t: "Tenant isolation", b: "Every row carries its org, enforced by composite keys and row-level security." },
              { t: "Least privilege", b: "Five roles. Interviewers see only the candidates they're interviewing." },
              { t: "Private resumes", b: "Uploaded through one-time signed URLs to private storage, never public." },
            ].map((x) => (
              <div key={x.t} className="rounded-xl bg-stone-50 p-5 ring-1 ring-stone-200">
                <p className="font-semibold text-stone-950">{x.t}</p>
                <p className="mt-2 text-sm leading-6 text-stone-600">{x.b}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* Guides */}
      <section className="py-24 sm:py-32">
        <Container>
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <SectionHeading eyebrow="Guides" title="Hire better, starting today" />
            <Link href="/guides" className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:text-brand-800">
              All guides <Arrow />
            </Link>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {guides.map((g) => (
              <Link
                key={g.slug}
                href={`/guides/${g.slug}`}
                className="group rounded-2xl border border-stone-200 bg-white p-7 transition hover:border-brand-300"
              >
                <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{g.category}</p>
                <h3 className="mt-3 text-lg font-semibold leading-snug text-stone-950 group-hover:text-brand-800">{g.title}</h3>
                <p className="mt-3 text-sm leading-6 text-stone-600">{g.description}</p>
                <p className="mt-5 text-xs text-stone-500">{g.readingMinutes} min read</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      {/* FAQ */}
      <section className="pb-24 sm:pb-32">
        <Container className="grid gap-12 lg:grid-cols-[1fr_2fr]">
          <div>
            <SectionHeading eyebrow="FAQ" title="Questions, answered" />
            <p className="mt-4 text-stone-600">
              Something else?{" "}
              <a href={`mailto:${site.email}`} className="font-medium text-brand-700 hover:text-brand-800">
                Email us
              </a>{" "}
              or{" "}
              <Link href="/demo" className="font-medium text-brand-700 hover:text-brand-800">
                book a demo
              </Link>
              .
            </p>
          </div>
          <FaqList faqs={faqs} />
        </Container>
      </section>

      <CtaBand />
    </>
  );
}
