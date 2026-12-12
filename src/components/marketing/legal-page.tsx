import Link from "next/link";
import type { ReactNode } from "react";
import { breadcrumbLd } from "@/lib/marketing/seo";
import { legal, type LegalBlock, type LegalDocument } from "@/lib/marketing/legal";
import { Breadcrumbs, Container, JsonLd } from "./ui";

const dateFmt = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

/** **bold**, [links](/path), and [[placeholders]] a draft still has to fill in. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*.+?\*\*|\[\[.+?\]\]|\[[^\]]+\]\([^)]+\))/g).map((part, i) => {
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("[[")) {
      return (
        <mark key={i} className="rounded-sm bg-amber-200 px-1 text-amber-950">
          [{part.slice(2, -2)}]
        </mark>
      );
    }
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return part;
    const [, label, href] = link;
    return href.startsWith("/") ? (
      <Link key={i} href={href}>
        {label}
      </Link>
    ) : (
      <a key={i} href={href}>
        {label}
      </a>
    );
  });
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case "p":
      return <p>{inline(block.text)}</p>;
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
    case "table":
      return (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={block.head.join(", ")}>
          <table className="w-full min-w-[32rem] border-collapse text-left text-[0.9375rem] leading-6">
            <thead>
              <tr className="border-b border-stone-300 text-stone-900">
                {block.head.map((cell) => (
                  <th key={cell} scope="col" className="py-2.5 pr-5 align-bottom font-semibold">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]} className="border-b border-stone-200 align-top">
                  {row.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row" className="w-1/3 py-3 pr-5 font-medium text-stone-900">
                        {inline(cell)}
                      </th>
                    ) : (
                      <td key={i} className="py-3 pr-5">
                        {inline(cell)}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function LegalPage({ doc }: { doc: LegalDocument }) {
  const trail = [{ name: doc.title, path: doc.path }];
  return (
    <>
      <JsonLd data={breadcrumbLd(trail)} />
      <Container className="pt-10">
        <Breadcrumbs trail={trail} />
      </Container>

      <Container className="max-w-5xl pt-10 pb-10">
        {!legal.published && (
          <p role="status" className="mb-8 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 ring-1 ring-amber-300">
            <strong className="font-semibold">Draft for legal review.</strong> This isn&apos;t in effect and doesn&apos;t appear on the
            live site. Highlighted text still has to be filled in.
          </p>
        )}
        <h1 className="text-4xl font-semibold tracking-tight text-balance text-stone-950 sm:text-5xl">{doc.title}</h1>
        <p className="mt-4 text-sm text-stone-500">
          {legal.effectiveDate ? (
            <>
              In effect from <time dateTime={legal.effectiveDate}>{dateFmt.format(new Date(legal.effectiveDate))}</time>
            </>
          ) : (
            "No effective date yet"
          )}
        </p>
      </Container>

      <Container className="grid max-w-5xl gap-12 pb-24 lg:grid-cols-[1fr_15rem]">
        <div className="min-w-0">
          <section aria-labelledby="summary" className="rounded-2xl bg-brand-50 p-6 ring-1 ring-brand-200 sm:p-8">
            <h2 id="summary" className="text-lg font-semibold text-stone-950">
              The short version
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-7 text-stone-700">
              {doc.summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-stone-500">This summary is here to help. The full text below is what applies.</p>
          </section>

          <div className="prose-wexley mt-10">
            {doc.sections.flatMap((section, i) => [
              <h2 key={section.id} id={section.id}>
                {i + 1}. {section.title}
              </h2>,
              ...section.blocks.map((block, j) => <Block key={`${section.id}-${j}`} block={block} />),
            ])}
          </div>
        </div>

        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-xs font-semibold tracking-wider text-stone-500 uppercase">On this page</p>
            <ul className="mt-4 space-y-2.5 border-l border-stone-200 text-sm">
              {doc.sections.map((section) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className="-ml-px block border-l border-transparent pl-4 text-stone-600 hover:border-brand-500 hover:text-stone-950">
                    {section.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </Container>
    </>
  );
}
