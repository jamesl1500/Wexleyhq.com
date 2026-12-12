import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Faq, JsonLdObject } from "@/lib/marketing/seo";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

export function Container({ className, ...props }: ComponentProps<"div">) {
  return <div className={cx("mx-auto w-full max-w-6xl px-6", className)} {...props} />;
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "inverse";

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-brand-600 text-white hover:bg-brand-700 hover:shadow-lg hover:shadow-brand-900/25 focus-visible:outline-brand-600",
  secondary:
    "bg-white text-stone-900 ring-1 ring-stone-300 ring-inset hover:bg-stone-50 hover:ring-stone-400 focus-visible:outline-stone-900",
  ghost: "text-stone-700 hover:text-stone-950 hover:bg-stone-100 focus-visible:outline-stone-900",
  inverse: "bg-white text-stone-950 hover:bg-brand-50 focus-visible:outline-white",
};

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <Link
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition duration-200 hover:-translate-y-px active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transform-none",
        size === "sm" && "h-9 px-3.5 text-sm",
        size === "md" && "h-11 px-5 text-[0.9375rem]",
        size === "lg" && "h-12 px-6 text-base",
        buttonStyles[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={cx("size-4", className)}>
      <path d="M3 8h10m0 0L9 4m4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Check({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={cx("size-4 shrink-0", className)}>
      <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cx(
        "flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-stone-500 uppercase",
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 bg-brand-600" />
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  lead,
  align = "left",
  as: Tag = "h2",
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: "left" | "center";
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <div className={cx(align === "center" && "mx-auto text-center", "max-w-3xl", className)}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <Tag
        className={cx(
          "mt-4 font-heading font-semibold tracking-[-0.02em] text-balance text-stone-950",
          Tag === "h1" ? "text-4xl sm:text-5xl lg:text-6xl" : "text-3xl sm:text-4xl",
        )}
      >
        {title}
      </Tag>
      {lead && <p className="mt-5 text-lg leading-8 text-pretty text-stone-600">{lead}</p>}
    </div>
  );
}

export function CheckList({ items, className }: { items: ReactNode[]; className?: string }) {
  return (
    <ul className={cx("space-y-3", className)}>
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-stone-700">
          <span className="mt-0.5 flex size-5 items-center justify-center rounded-sm bg-brand-100 text-brand-700">
            <Check className="size-3.5" />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y divide-stone-200 border-y border-stone-200">
      {faqs.map((f) => (
        <details key={f.q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-left font-medium text-stone-900">
            <h3 className="text-base">{f.q}</h3>
            <span className="mt-1 text-stone-400 transition group-open:rotate-45" aria-hidden="true">
              <svg viewBox="0 0 16 16" className="size-4" fill="none">
                <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </span>
          </summary>
          <p className="mt-3 max-w-3xl leading-7 text-stone-600">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
  // Escape "<" so content can never close the script tag.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}

/** Dark closing call-to-action used at the bottom of most pages. */
export function CtaBand({
  title = "See your next hire's application fill itself in.",
  lead = "Book a 25-minute demo and we'll run your own job description through Wexley, or start free and publish your first role today.",
  primary = { href: "/demo", label: "Book a demo" },
  secondary = { href: "/signup", label: "Start free" },
}: {
  title?: string;
  lead?: string;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="px-4 pb-4 sm:px-6 sm:pb-6">
      <div className="relative isolate overflow-hidden rounded-3xl bg-stone-950 px-6 py-20 sm:py-24">
        <div
          aria-hidden="true"
          className="absolute -top-40 left-1/2 -z-10 h-80 w-[48rem] -translate-x-1/2 rounded-full bg-brand-600/40 blur-3xl"
        />
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="font-heading text-3xl font-semibold tracking-[-0.02em] text-balance text-white sm:text-5xl">{title}</h2>
          <p className="mt-5 text-lg leading-8 text-pretty text-stone-300">{lead}</p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href={primary.href} variant="inverse" size="lg">
              {primary.label}
              <Arrow />
            </ButtonLink>
            <ButtonLink
              href={secondary.href}
              size="lg"
              variant="ghost"
              className="text-white ring-1 ring-white/25 ring-inset hover:bg-white/10 hover:text-white"
            >
              {secondary.label}
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Breadcrumbs({ trail }: { trail: { name: string; path: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-stone-500">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <Link href="/" className="hover:text-stone-900">
            Home
          </Link>
        </li>
        {trail.map((item, i) => (
          <li key={item.path} className="flex items-center gap-1.5">
            <span aria-hidden="true">/</span>
            {i === trail.length - 1 ? (
              <span aria-current="page" className="text-stone-700">
                {item.name}
              </span>
            ) : (
              <Link href={item.path} className="hover:text-stone-900">
                {item.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * Placeholder for a marketing detail page's hero while its URL-specific content
 * streams in on client navigation. Matches the hero's layout so nothing jumps.
 * Direct visits never see it: these pages are prerendered in full.
 */
export function DetailSkeleton({ aside = true }: { aside?: boolean }) {
  return (
    <Container
      aria-busy="true"
      className={cx("grid items-center gap-14 pt-10 pb-20 lg:pb-28", aside && "lg:grid-cols-2")}
    >
      <div className="animate-pulse">
        <div className="h-4 w-40 rounded-sm bg-stone-200/70" />
        <div className="mt-10 h-3 w-28 rounded-sm bg-stone-200/70" />
        <div className="mt-5 h-11 w-full max-w-lg rounded-sm bg-stone-200/70" />
        <div className="mt-3 h-11 w-2/3 rounded-sm bg-stone-200/70" />
        <div className="mt-7 h-4 w-full max-w-xl rounded-sm bg-stone-200/60" />
        <div className="mt-3 h-4 w-5/6 max-w-xl rounded-sm bg-stone-200/60" />
        <div className="mt-9 flex gap-3">
          <div className="h-12 w-40 rounded-md bg-stone-200/70" />
          <div className="h-12 w-32 rounded-md bg-stone-200/50" />
        </div>
      </div>
      {aside && <div className="hidden h-96 animate-pulse rounded-2xl bg-stone-200/50 lg:block" />}
    </Container>
  );
}
