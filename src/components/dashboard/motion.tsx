"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * A number that counts up to its value on first render and eases between values
 * when it changes. Screen readers get the final value straight away.
 */
export function CountUp({ value, duration = 700 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef<number | null>(null);

  useIsoLayoutEffect(() => {
    const start = from.current ?? 0;
    from.current = value;
    if (prefersReducedMotion() || start === value) {
      setShown(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  return (
    <>
      <span aria-hidden="true">{shown.toLocaleString("en-US")}</span>
      <span className="sr-only">{value.toLocaleString("en-US")}</span>
    </>
  );
}

const subscribeNever = () => () => {};

/** True after hydration, so client-only formatting (local time zones) can't mismatch. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

const TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric" });
const UTC = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

/** Formats a timestamp in the viewer's own time zone ("Tue, Dec 15 · 3:00 PM"). */
export function formatLocal(iso: string, style: "datetime" | "time" | "day" = "datetime"): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (style === "time") return TIME.format(d);
  if (style === "day") return DAY.format(d);
  return `${DAY.format(d)} · ${TIME.format(d)}`;
}

export function LocalTime({ iso, style = "datetime" }: { iso: string; style?: "datetime" | "time" | "day" }) {
  const hydrated = useHydrated();
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {hydrated ? formatLocal(iso, style) : UTC.format(new Date(iso))}
    </time>
  );
}

/** "Good morning, Ada" in the viewer's local time; "Welcome back" until hydrated. */
export function Greeting({ name }: { name?: string | null }) {
  const hydrated = useHydrated();
  let text = "Welcome back";
  if (hydrated) {
    const h = new Date().getHours();
    text = h < 5 ? "Working late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }
  return <span suppressHydrationWarning>{name ? `${text}, ${name}` : text}</span>;
}
