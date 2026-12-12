import { cacheLife } from "next/cache";
import Link from "next/link";
import { legal, legalLinks } from "@/lib/marketing/legal";
import { footerNav, site } from "@/lib/marketing/site";
import { Container } from "./ui";
import { Logo } from "./logo";

/** Cached so the footer can be prerendered; checked daily so it turns over in January. */
async function currentYear() {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}

export async function Footer() {
  return (
    <footer className="border-t border-stone-200 bg-white">
      <Container className="grid gap-12 py-16 lg:grid-cols-[1.2fr_2fr]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-6 text-stone-600">
            The applicant tracking system where candidates apply in seconds and every application arrives
            complete.
          </p>
          <a href={`mailto:${site.email}`} className="mt-4 inline-block text-sm font-medium text-brand-700 hover:text-brand-800">
            {site.email}
          </a>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          {footerNav.map((group) => (
            <div key={group.label}>
              <p className="text-sm font-semibold text-stone-900">{group.label}</p>
              <ul className="mt-4 space-y-3">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="text-sm text-stone-600 transition hover:text-stone-950">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </Container>
      <Container className="flex flex-col gap-2 border-t border-stone-100 py-6 text-sm text-stone-500 sm:flex-row sm:justify-between">
        <p>{await currentYear()} © {site.name}. All rights reserved.</p>
        {legal.published && (
          <nav aria-label="Legal" className="flex gap-5">
            {legalLinks.map((link) => (
              <Link key={link.href} href={link.href} className="transition hover:text-stone-950">
                {link.label}
              </Link>
            ))}
          </nav>
        )}
        <p>Built and designed by <a href="https://www.foundryframe.com" className="hover:text-stone-950">Foundry Frame</a>.</p>
      </Container>
    </footer>
  );
}
