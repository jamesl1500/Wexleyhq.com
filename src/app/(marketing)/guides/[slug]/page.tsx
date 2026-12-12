import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { Arrow, Breadcrumbs, ButtonLink, Container, CtaBand, DetailSkeleton, JsonLd } from "@/components/marketing/ui";
import { getGuide, guides, type GuideBlock } from "@/lib/marketing/content/guides";
import { articleLd, breadcrumbLd, pageMetadata } from "@/lib/marketing/seo";

export function generateStaticParams() {
  return guides.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  return pageMetadata({
    title: guide.title,
    description: guide.description,
    path: `/guides/${guide.slug}`,
    type: "article",
    publishedTime: guide.published,
    modifiedTime: guide.updated,
  });
}

/** Render **bold** spans in guide copy. */
function inline(text: string): ReactNode[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

function Block({ block }: { block: GuideBlock }) {
  switch (block.type) {
    case "p":
      return <p>{inline(block.text)}</p>;
    case "h2":
      return <h2 id={block.id}>{block.text}</h2>;
    case "h3":
      return <h3>{block.text}</h3>;
    case "ul":
      return (
        <ul>
          {block.items.map((item) => (
            <li key={item}>{inline(item)}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol>
          {block.items.map((item) => (
            <li key={item}>{inline(item)}</li>
          ))}
        </ol>
      );
    case "quote":
      return <blockquote>{block.text}</blockquote>;
    case "cta":
      return (
        <aside className="not-prose my-10 rounded-2xl bg-brand-50 p-6 ring-1 ring-brand-200 sm:p-8">
          <p className="text-lg font-semibold text-stone-950">Let candidates apply with their resume</p>
          <p className="mt-2 text-base leading-7 text-stone-700">
            Wexley fills in the application from the candidate&apos;s resume and lets them review every field. Free for
            your first role.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <ButtonLink href="/signup" size="sm" className="no-underline">
              Start free
            </ButtonLink>
            <ButtonLink href="/product/resume-autofill" size="sm" variant="secondary" className="no-underline">
              See how it works
            </ButtonLink>
          </div>
        </aside>
      );
  }
}

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

// The whole page depends on the URL, so it streams behind a hero-shaped
// fallback; that keeps the route's App Shell shared across links.
export default function GuidePage({ params }: PageProps<"/guides/[slug]">) {
  return (
    <Suspense fallback={<DetailSkeleton aside={false} />}>
      <Guide params={params} />
    </Suspense>
  );
}

async function Guide({ params }: Pick<PageProps<"/guides/[slug]">, "params">) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const path = `/guides/${guide.slug}`;
  const trail = [
    { name: "Guides", path: "/guides" },
    { name: guide.title, path },
  ];
  const toc = guide.body.filter((b): b is Extract<GuideBlock, { type: "h2" }> => b.type === "h2");
  const more = guides.filter((g) => g.slug !== guide.slug);

  return (
    <>
      <JsonLd
        data={[
          breadcrumbLd(trail),
          articleLd({
            title: guide.title,
            description: guide.description,
            path,
            published: guide.published,
            updated: guide.updated,
          }),
        ]}
      />

      <Container className="pt-10">
        <Breadcrumbs trail={trail} />
      </Container>

      <article>
        <Container className="max-w-3xl pt-10 pb-10">
          <p className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">{guide.category}</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance text-stone-950 sm:text-5xl">{guide.title}</h1>
          <p className="mt-5 text-xl leading-8 text-stone-600">{guide.description}</p>
          <p className="mt-6 text-sm text-stone-500">
            <time dateTime={guide.updated}>Updated {dateFmt.format(new Date(guide.updated))}</time> ·{" "}
            {guide.readingMinutes} min read
          </p>
        </Container>

        <Container className="grid max-w-5xl gap-12 pb-24 lg:grid-cols-[1fr_14rem]">
          <div className="prose-wexley min-w-0">
            {guide.body.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </div>
          {toc.length > 0 && (
            <nav aria-label="On this page" className="hidden lg:block">
              <div className="sticky top-24">
                <p className="text-xs font-semibold tracking-wider text-stone-400 uppercase">On this page</p>
                <ul className="mt-4 space-y-2.5 border-l border-stone-200 text-sm">
                  {toc.map((h) => (
                    <li key={h.id}>
                      <a href={`#${h.id}`} className="-ml-px block border-l border-transparent pl-4 text-stone-600 hover:border-brand-500 hover:text-stone-950">
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
                <div className="mt-8 rounded-xl bg-stone-950 p-5">
                  <p className="text-sm font-semibold text-white">See Wexley in action</p>
                  <p className="mt-1 text-xs leading-5 text-stone-400">A 25-minute demo with your own job.</p>
                  <Link href="/demo" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-300 hover:text-brand-200">
                    Book a demo <Arrow />
                  </Link>
                </div>
              </div>
            </nav>
          )}
        </Container>
      </article>

      <section className="border-t border-stone-200 bg-white py-20">
        <Container className="max-w-5xl">
          <h2 className="text-xl font-semibold text-stone-950">Keep reading</h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {more.map((g) => (
              <Link key={g.slug} href={`/guides/${g.slug}`} className="group rounded-2xl border border-stone-200 p-6 transition hover:border-brand-300">
                <p className="text-xs font-semibold tracking-wide text-brand-600 uppercase">{g.category}</p>
                <p className="mt-2 font-semibold text-stone-950 group-hover:text-brand-800">{g.title}</p>
                <p className="mt-2 text-sm text-stone-500">{g.readingMinutes} min read</p>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <div className="pt-6">
        <CtaBand />
      </div>
    </>
  );
}
