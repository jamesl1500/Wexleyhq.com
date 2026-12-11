"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { mainNav, type NavGroup } from "@/lib/marketing/site";
import { ButtonLink, cx } from "./ui";
import { Logo } from "./logo";

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  return (
    <header
      className={cx(
        "sticky top-0 z-50 border-b transition-colors",
        scrolled || mobileOpen
          ? "border-stone-200 bg-white/85 backdrop-blur-md"
          : "border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-8 px-6">
        <Link href="/" aria-label="Wexley home" className="shrink-0" onClick={() => setMobileOpen(false)}>
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {mainNav.map((group) => (
            <NavDropdown key={group.label} group={group} />
          ))}
          <Link
            href="/pricing"
            className="rounded-md px-3 py-2 text-[0.9375rem] text-stone-700 transition hover:text-stone-950"
          >
            Pricing
          </Link>
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link href="/login" className="px-3 py-2 text-[0.9375rem] text-stone-700 transition hover:text-stone-950">
            Sign in
          </Link>
          <ButtonLink href="/signup" variant="ghost" size="sm">
            Start free
          </ButtonLink>
          <ButtonLink href="/demo" size="sm">
            Book a demo
          </ButtonLink>
        </div>

        <button
          type="button"
          className="ml-auto inline-flex size-10 items-center justify-center rounded-md text-stone-700 hover:bg-stone-100 lg:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
          onClick={() => setMobileOpen((o) => !o)}
        >
          <span className="sr-only">{mobileOpen ? "Close menu" : "Open menu"}</span>
          <svg viewBox="0 0 20 20" className="size-5" fill="none" aria-hidden="true">
            {mobileOpen ? (
              <path d="M5 5l10 10M15 5 5 15" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            ) : (
              <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-menu"
          className="h-[calc(100dvh-4rem)] overflow-y-auto border-t border-stone-200 bg-white px-6 pb-10 lg:hidden"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setMobileOpen(false);
          }}
        >
          {mainNav.map((group) => (
            <div key={group.label} className="border-b border-stone-100 py-5">
              <p className="text-xs font-semibold tracking-wider text-stone-400 uppercase">{group.label}</p>
              <ul className="mt-3 space-y-1">
                {group.href && (
                  <li>
                    <Link href={group.href} className="block py-1.5 font-medium text-stone-900">
                      {group.label} overview
                    </Link>
                  </li>
                )}
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="block py-1.5 font-medium text-stone-900">
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <Link href="/pricing" className="block border-b border-stone-100 py-5 font-medium text-stone-900">
            Pricing
          </Link>
          <div className="mt-6 grid gap-3">
            <ButtonLink href="/demo" size="lg">
              Book a demo
            </ButtonLink>
            <ButtonLink href="/signup" variant="secondary" size="lg">
              Start free
            </ButtonLink>
            <Link href="/login" className="py-2 text-center font-medium text-stone-700">
              Sign in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

function NavDropdown({ group }: { group: NavGroup }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hide = () => {
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  };

  return (
    <div ref={ref} className="relative" onMouseEnter={show} onMouseLeave={hide}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "flex items-center gap-1 rounded-md px-3 py-2 text-[0.9375rem] transition",
          open ? "text-stone-950" : "text-stone-700 hover:text-stone-950",
        )}
      >
        {group.label}
        <svg viewBox="0 0 12 12" className={cx("size-3 transition", open && "rotate-180")} aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <div className="absolute top-full left-0 pt-2" onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
          <div className="w-[22rem] animate-fade-up rounded-2xl border border-stone-200 bg-white p-2 shadow-xl shadow-stone-900/10">
            <ul>
              {group.items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="block rounded-xl px-4 py-3 transition hover:bg-stone-50">
                    <span className="block text-sm font-medium text-stone-900">{item.label}</span>
                    {item.description && (
                      <span className="mt-0.5 block text-sm leading-5 text-stone-500">{item.description}</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            {group.href && (
              <Link
                href={group.href}
                className="mt-1 flex items-center justify-between rounded-xl bg-stone-50 px-4 py-3 text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                See the whole platform
                <span aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
