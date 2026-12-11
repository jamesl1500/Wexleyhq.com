"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";

type Neighbour = { id: string; name: string } | null;

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** Step through a job's candidates: buttons, plus "k" (previous) and "j" (next). */
export function CandidateNav({ previous, next }: { previous: Neighbour; next: Neighbour }) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[aria-modal="true"]')) return;
      const target = e.key === "j" ? next : e.key === "k" ? previous : null;
      if (target) {
        e.preventDefault();
        router.push(`/dashboard/applications/${target.id}`);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previous, next, router]);

  if (!previous && !next) return null;
  const arrow = (dir: "prev" | "next") => (
    <svg viewBox="0 0 16 16" fill="none" className="size-4" aria-hidden="true">
      <path d={dir === "prev" ? "M10 4 6 8l4 4" : "m6 4 4 4-4 4"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  return (
    <nav aria-label="Other candidates for this job" className="flex items-center gap-1">
      {previous ? (
        <Link href={`/dashboard/applications/${previous.id}`} className={cx(buttonClass.secondary, "px-2.5")} title={`Previous: ${previous.name} (k)`}>
          {arrow("prev")}
          <span className="sr-only">Previous candidate: {previous.name}</span>
        </Link>
      ) : (
        <span className={cx(buttonClass.secondary, "px-2.5 opacity-40")} aria-hidden="true">
          {arrow("prev")}
        </span>
      )}
      {next ? (
        <Link href={`/dashboard/applications/${next.id}`} className={cx(buttonClass.secondary, "px-2.5")} title={`Next: ${next.name} (j)`}>
          {arrow("next")}
          <span className="sr-only">Next candidate: {next.name}</span>
        </Link>
      ) : (
        <span className={cx(buttonClass.secondary, "px-2.5 opacity-40")} aria-hidden="true">
          {arrow("next")}
        </span>
      )}
    </nav>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard blocked; nothing useful to show.
        }
      }}
      className="ml-1.5 inline-flex rounded p-0.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
    >
      {copied ? (
        <svg viewBox="0 0 16 16" fill="none" className="size-3.5 animate-scale-in text-emerald-600" aria-hidden="true">
          <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 16 16" fill="none" className="size-3.5" aria-hidden="true">
          <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M10.5 3.5v-.5A1.5 1.5 0 0 0 9 1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      )}
    </button>
  );
}
