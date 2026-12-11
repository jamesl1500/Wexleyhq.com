"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

type Style = "datetime" | "date" | "time" | "weekday-date";

const OPTIONS: Record<Style, Intl.DateTimeFormatOptions> = {
  datetime: { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" },
  date: { month: "short", day: "numeric", year: "numeric" },
  time: { hour: "numeric", minute: "2-digit", timeZoneName: "short" },
  "weekday-date": { weekday: "long", month: "long", day: "numeric" },
};

/** Format in a given zone; exported for tests. */
export function formatLocal(iso: string, style: Style, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", { ...OPTIONS[style], timeZone }).format(new Date(iso));
}

/**
 * A time in the reader's own time zone. The server doesn't know that zone, so
 * it renders UTC (labelled), and the browser swaps in local time once hydrated.
 */
export function LocalTime({ iso, style = "datetime", className }: { iso: string; style?: Style; className?: string }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const zone = hydrated ? undefined : "UTC";
  return (
    <time dateTime={iso} className={className}>
      {formatLocal(iso, style, zone)}
    </time>
  );
}
