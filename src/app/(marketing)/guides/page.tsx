import Link from "next/link";
import { Arrow, Breadcrumbs, Container, CtaBand, JsonLd, SectionHeading } from "@/components/marketing/ui";
import { guides } from "@/lib/marketing/content/guides";
import { breadcrumbLd, pageMetadata } from "@/lib/marketing/seo";
import { absoluteUrl } from "@/lib/marketing/site";

export const metadata = pageMetadata({
  title: "Hiring Guides for Recruiters & Hiring Managers",
  description:
    "Practical, no-fluff guides to modern recruiting: reducing application drop-off, running structured interviews with scorecards, and using AI in hiring responsibly.",
  path: "/guides",
});

const trail = [{ name: "Guides", path: "/guides" }];

export default function GuidesPage() {
  const [featured, ...rest] = guides;
  return (
    <>
      <JsonLd
        data={[
          breadcrumbLd(trail),
          {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            name: "Wexley hiring guides",
            url: absoluteUrl("/guides"),
            hasPart: guides.map((g) => ({
              "@type": "Article",
              headline: g.title,
              url: absoluteUrl(`/guides/${g.slug}`),
            })),
          },
        ]}
      />
      <Container className="pt-10 pb-16">
        <Breadcrumbs trail={trail} />
        <SectionHeading
          as="h1"
          eyebrow="Guides"
          title="Playbooks for hiring teams that move fast"
          lead="Practical advice on candidate experience, interviewing and responsible AI, written for the people actually doing the hiring."
          className="mt-8"
        />
      </Container>

      <Container className="pb-24">
        <Link
          href={`/guides/${featured.slug}`}
          className="group grid gap-8 rounded-3xl bg-stone-950 p-8 transition hover:bg-stone-900 sm:p-12 lg:grid-cols-[2fr_1fr]"
        >
          <div>
            <p className="font-mono text-xs tracking-[0.16em] text-brand-300 uppercase">Featured · {featured.category}</p>
            <h2 className="font-heading mt-4 text-2xl font-semibold tracking-[-0.02em] text-balance text-white sm:text-3xl">{featured.title}</h2>
            <p className="mt-4 leading-7 text-stone-300">{featured.description}</p>
          </div>
          <div className="flex items-end lg:justify-end">
            <span className="inline-flex items-center gap-2 font-medium text-white">
              Read the guide · {featured.readingMinutes} min <Arrow />
            </span>
          </div>
        </Link>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {rest.map((g) => (
            <Link
              key={g.slug}
              href={`/guides/${g.slug}`}
              className="group flex flex-col rounded-2xl border border-stone-200 bg-white p-8 transition hover:border-brand-300"
            >
              <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{g.category}</p>
              <h2 className="mt-3 text-xl font-semibold leading-snug text-stone-950 group-hover:text-brand-800">{g.title}</h2>
              <p className="mt-3 flex-1 leading-7 text-stone-600">{g.description}</p>
              <p className="mt-6 text-sm text-stone-500">{g.readingMinutes} min read</p>
            </Link>
          ))}
        </div>
      </Container>

      <CtaBand />
    </>
  );
}
