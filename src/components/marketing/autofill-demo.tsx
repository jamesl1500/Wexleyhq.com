"use client";

import { useEffect, useRef, useState } from "react";
import { AiBadge, Window } from "./mockups";
import { cx } from "./ui";

const FIELDS = [
  { label: "Full name", value: "Priya Raman" },
  { label: "Email", value: "priya.raman@example.com" },
  { label: "Location", value: "Denver, CO" },
  { label: "LinkedIn", value: "linkedin.com/in/priyaraman" },
  { label: "Years with Kubernetes", value: "5" },
];

type Phase = "idle" | "uploading" | "reading" | "filling" | "done";

/**
 * A scripted replay of the real apply flow: upload, read, fill only empty fields,
 * badge each one. Starts once when scrolled into view and can be replayed.
 */
export function AutofillDemo({ className }: { className?: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [filled, setFilled] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const started = useRef(false);

  const run = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setFilled(0);
    setPhase("uploading");
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, ms));
    at(700, () => setPhase("reading"));
    at(1900, () => setPhase("filling"));
    FIELDS.forEach((_, i) => at(2000 + i * 260, () => setFilled(i + 1)));
    at(2000 + FIELDS.length * 260, () => setPhase("done"));
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !started.current) {
          started.current = true;
          if (reduced) {
            setFilled(FIELDS.length);
            setPhase("done");
          } else {
            run();
          }
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    const pending = timers.current;
    return () => {
      observer.disconnect();
      pending.forEach(clearTimeout);
    };
  }, []);

  const status =
    phase === "uploading"
      ? "Uploading priya-raman-resume.pdf…"
      : phase === "reading"
        ? "Reading your resume…"
        : phase === "filling"
          ? "Filling in what we found…"
          : phase === "done"
            ? `We filled ${FIELDS.length} fields from your resume. Please check them before you submit.`
            : "Upload your resume and we'll fill in the form for you.";

  return (
    <div ref={ref} className={className}>
      <Window url="wexleyhq.com/jobs/harbor-labs/senior-platform-engineer">
        <div className="p-5 sm:p-7">
          <p className="text-base font-semibold text-stone-900">Apply for Senior Platform Engineer</p>

          <div
            className={cx(
              "mt-4 flex items-center gap-3 rounded-xl border border-dashed px-4 py-3 transition",
              phase === "idle" ? "border-stone-300 bg-stone-50" : "border-brand-300 bg-brand-50/60",
            )}
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-stone-500 ring-1 ring-stone-200">
              {phase === "uploading" || phase === "reading" ? (
                <span className="size-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
              ) : (
                <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden="true">
                  <path d="M4 1.5h5L12.5 5v9.5h-8.5z M9 1.5V5h3.5" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <p className="text-sm text-stone-700" aria-live="polite">
              {status}
            </p>
          </div>

          <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
            {FIELDS.map((f, i) => {
              const isFilled = i < filled;
              return (
                <div key={f.label} className={cx(i === FIELDS.length - 1 && "sm:col-span-2")}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-stone-700">{f.label}</span>
                    {isFilled && <AiBadge />}
                  </div>
                  <div
                    className={cx(
                      "flex h-9 items-center rounded-lg border px-3 text-sm transition-all duration-300",
                      isFilled
                        ? "border-brand-300 bg-brand-50/40 text-stone-900"
                        : "border-stone-200 bg-white text-transparent",
                    )}
                  >
                    <span className={cx("truncate", isFilled && "animate-fade-up")}>{isFilled ? f.value : "—"}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={run}
              className="text-xs font-medium text-stone-500 underline-offset-4 hover:text-stone-900 hover:underline"
            >
              Replay
            </button>
            <span
              className={cx(
                "rounded-lg px-4 py-2 text-sm font-medium transition",
                phase === "done" ? "bg-brand-600 text-white" : "bg-stone-100 text-stone-400",
              )}
            >
              Review & submit
            </span>
          </div>
        </div>
      </Window>
    </div>
  );
}
