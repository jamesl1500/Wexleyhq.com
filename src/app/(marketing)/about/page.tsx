import { Breadcrumbs, Container, CtaBand, JsonLd, SectionHeading } from "@/components/marketing/ui";
import { breadcrumbLd, organizationLd, pageMetadata } from "@/lib/marketing/seo";

export const metadata = pageMetadata({
  title: "About Wexley",
  description:
    "Wexley is building hiring software that respects candidates' time and keeps people in charge of decisions about people. Read why we started with the application form.",
  path: "/about",
});

const trail = [{ name: "About", path: "/about" }];

const beliefs = [
  {
    title: "Respect the candidate's time",
    body: "Applying for a job is already stressful. Retyping a resume into a form is a tax nobody should pay. Every hour we save candidates also makes hiring better for employers.",
  },
  {
    title: "People decide about people",
    body: "AI is very good at reading documents and terrible at being accountable. We use it for the first job and leave the second to humans.",
  },
  {
    title: "Structure beats instinct",
    body: "Consistent stages and evidence-based scorecards make hiring fairer and faster. Good process should be the default, not a consulting project.",
  },
  {
    title: "Security is a feature",
    body: "Candidate data is personal. Isolation and least-privilege access are built into the database, not bolted on later.",
  },
];

export default function AboutPage() {
  return (
    <>
      <JsonLd data={[breadcrumbLd(trail), organizationLd()]} />
      <Container className="max-w-3xl pt-10 pb-20">
        <Breadcrumbs trail={trail} />
        <SectionHeading
          as="h1"
          eyebrow="About"
          title="We're fixing hiring, starting with the form."
          className="mt-8"
        />
        <div className="prose-wexley mt-8">
          <p>
            Every hiring process has the same awkward moment. A great candidate finds your role, gets excited, clicks
            “Apply”, and is asked to retype the resume they just uploaded, field by field. Some push through. Many
            don&apos;t. The people who leave are often the ones with the most options.
          </p>
          <p>
            We started Wexley to remove that moment. Candidates upload a resume, Claude fills in the application, and
            they review it before submitting. Recruiters get complete, structured applications, and nobody has to trust
            a black-box score to get there.
          </p>
          <p>
            From there we&apos;re building the rest of a modern applicant tracking system around the same ideas: fast
            careers pages, clear pipelines, structured interviews and access controls that take candidate privacy
            seriously.
          </p>
        </div>
      </Container>

      <section className="border-y border-stone-200 bg-white py-24">
        <Container>
          <SectionHeading eyebrow="What we believe" title="The principles behind the product" />
          <div className="mt-14 grid gap-10 md:grid-cols-2">
            {beliefs.map((b) => (
              <div key={b.title} className="border-l-2 border-brand-300 pl-6">
                <h3 className="text-lg font-semibold text-stone-950">{b.title}</h3>
                <p className="mt-2 leading-7 text-stone-600">{b.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <div className="pt-24">
        <CtaBand />
      </div>
    </>
  );
}
