"use client";

import { useEffect, useState } from "react";
import { cx } from "@/components/marketing/ui";

/** Share the job: the native share sheet where there is one, otherwise copy the link. */
export function ShareButton({ title, className }: { title: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.href.split("#")[0];
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: nothing useful to do.
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      className={cx(
        "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-stone-700 ring-1 ring-stone-300 transition hover:bg-stone-50",
        className,
      )}
    >
      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4">
        {copied ? (
          <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path
            d="M8 2.5v7M5 5l3-3 3 3M3.5 9v3a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5V9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

/**
 * Phones: a bar pinned to the bottom with an Apply button, hidden once the
 * application form itself is on screen.
 */
export function MobileApplyBar({ targetId }: { targetId: string }) {
  const [formVisible, setFormVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setFormVisible(entry.isIntersecting || entry.boundingClientRect.top < 0), {
      rootMargin: "0px 0px -20% 0px",
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  return (
    <div
      className={cx(
        "fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 p-3 backdrop-blur transition-transform duration-300 lg:hidden",
        formVisible ? "translate-y-full" : "translate-y-0",
      )}
      aria-hidden={formVisible}
    >
      <a
        href={`#${targetId}`}
        tabIndex={formVisible ? -1 : undefined}
        className="flex h-12 w-full items-center justify-center rounded-lg bg-(--accent) text-[0.9375rem] font-semibold text-white shadow-sm active:scale-[0.99]"
      >
        Apply for this role
      </a>
    </div>
  );
}
