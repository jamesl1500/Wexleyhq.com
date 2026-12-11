import Link from "next/link";
import { guides } from "@/lib/marketing/content/guides";
import { ButtonLink, Container } from "./ui";

/** Shared post-conversion page: confirm, set expectations, keep the visitor engaged. */
export function ThanksPage({
  title,
  lead,
  steps,
  cta,
}: {
  title: string;
  lead: string;
  steps: string[];
  cta: { href: string; label: string };
}) {
  return (
    <Container className="max-w-3xl py-20 sm:py-28">
      <span className="flex size-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
        <svg viewBox="0 0 20 20" className="size-6" fill="none" aria-hidden="true">
          <path d="m4.5 10.5 3.5 3.5 7.5-8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <h1 className="mt-6 text-4xl font-semibold tracking-tight text-stone-950">{title}</h1>
      <p className="mt-4 text-lg leading-8 text-stone-600">{lead}</p>

      <h2 className="mt-12 text-sm font-semibold tracking-wide text-stone-500 uppercase">What happens next</h2>
      <ol className="mt-5 space-y-4">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-4">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
              {i + 1}
            </span>
            <span className="pt-0.5 text-stone-700">{s}</span>
          </li>
        ))}
      </ol>

      <div className="mt-10">
        <ButtonLink href={cta.href} variant="secondary">
          {cta.label}
        </ButtonLink>
      </div>

      <div className="mt-16 border-t border-stone-200 pt-10">
        <h2 className="font-semibold text-stone-950">While you wait</h2>
        <ul className="mt-4 space-y-3">
          {guides.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="text-brand-700 hover:text-brand-800">
                {g.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Container>
  );
}
