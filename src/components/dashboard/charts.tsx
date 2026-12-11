"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { cx } from "@/components/marketing/ui";

/**
 * Small single-series charts for the overview. One hue (brand) for magnitude,
 * values in text ink, a hover tooltip per mark, and a table for screen readers.
 */

const DAY_LABEL = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "narrow", timeZone: "UTC" });

export function DailyBars({ data, label }: { data: { day: string; count: number }[]; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.count));
  const total = data.reduce((n, d) => n + d.count, 0);
  const focus = active ?? data.length - 1;
  const current = data[focus];

  return (
    <figure>
      <div className="flex items-baseline justify-between gap-3">
        <figcaption className="text-sm text-stone-500">{label}</figcaption>
        <p className="text-sm text-stone-600 tabular-nums" aria-hidden="true">
          {current ? (
            <>
              <span className="font-semibold text-stone-950">{current.count}</span> on {DAY_LABEL.format(new Date(current.day))}
            </>
          ) : null}
        </p>
      </div>
      <div className="relative mt-4" onMouseLeave={() => setActive(null)} aria-hidden="true">
        {/* Recessive guide lines at max and half. */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-stone-200" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-stone-100" />
        <div className="flex h-28 items-end gap-[2px]">
          {data.map((d, i) => {
            const pct = (d.count / max) * 100;
            return (
              <button
                key={d.day}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                className="group relative flex h-full flex-1 items-end"
              >
                <span
                  className={cx(
                    "block w-full origin-bottom animate-grow-y rounded-t-[4px] transition-colors",
                    d.count === 0 ? "bg-stone-200" : i === focus ? "bg-brand-600" : "bg-brand-400 group-hover:bg-brand-500",
                  )}
                  style={{ height: `${Math.max(pct, 3)}%`, animationDelay: `${i * 25}ms` } as CSSProperties}
                />
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex gap-[2px] text-center text-[0.625rem] text-stone-400">
          {data.map((d, i) => (
            <span key={d.day} className={cx("flex-1", i === focus && "font-semibold text-stone-700")}>
              {WEEKDAY.format(new Date(d.day))}
            </span>
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>
          {label}: {total} in total
        </caption>
        <thead>
          <tr>
            <th>Day</th>
            <th>Applications</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <td>{DAY_LABEL.format(new Date(d.day))}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export type BarRow = { key: string; label: string; value: number; href?: string };

/** Horizontal bars with direct labels: the pipeline funnel and application sources. */
export function BarList({ rows, emptyText, unit }: { rows: BarRow[]; emptyText: string; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((n, r) => n + r.value, 0);
  if (total === 0) return <p className="py-6 text-center text-sm text-stone-500">{emptyText}</p>;

  return (
    <ul className="stagger space-y-2.5">
      {rows.map((r, i) => {
        const pct = (r.value / max) * 100;
        const share = Math.round((r.value / total) * 100);
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate text-stone-700">{r.label}</span>
              <span className="shrink-0 text-stone-500 tabular-nums">
                <span className="font-medium text-stone-900">{r.value.toLocaleString("en-US")}</span>
                <span className="ml-1.5 text-xs">{share}%</span>
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
              <div
                className="h-full origin-left animate-grow-x rounded-full bg-brand-500 transition-[width] duration-500 group-hover:bg-brand-600"
                style={{ width: `${Math.max(pct, r.value > 0 ? 2 : 0)}%`, animationDelay: `${i * 60}ms` }}
              />
            </div>
          </>
        );
        return (
          <li
            key={r.key}
            className="animate-fade-up"
            style={{ "--i": i } as CSSProperties}
            title={`${r.label}: ${r.value.toLocaleString("en-US")} ${unit} (${share}%)`}
          >
            {r.href ? (
              <Link href={r.href} className="group block rounded-md outline-offset-4">
                {body}
              </Link>
            ) : (
              <div className="group">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
