"use client";

import Link from "next/link";
import { useDeferredValue, useMemo, useState } from "react";
import { cx } from "@/components/marketing/ui";

export type RoleCard = {
  id: string;
  title: string;
  slug: string;
  department: string | null;
  location: string | null;
  remoteType: string | null;
  meta: string[];
  salary: string | null;
  isNew: boolean;
};

const WORKPLACES = [
  { value: "", label: "Any workplace" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
  { value: "onsite", label: "On-site" },
];

const OTHER = "Other roles";

/** Search, filter and browse a company's open roles, grouped by department. */
export function RoleBrowser({ orgSlug, roles }: { orgSlug: string; roles: RoleCard[] }) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const [workplace, setWorkplace] = useState("");
  const q = useDeferredValue(query.trim().toLowerCase());

  const departments = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of roles) counts.set(r.department ?? OTHER, (counts.get(r.department ?? OTHER) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => (a[0] === OTHER ? 1 : b[0] === OTHER ? -1 : a[0].localeCompare(b[0])));
  }, [roles]);

  const groups = useMemo(() => {
    const matches = roles.filter(
      (r) =>
        (!department || (r.department ?? OTHER) === department) &&
        (!workplace || r.remoteType === workplace) &&
        (!q || [r.title, r.department, r.location].some((v) => v?.toLowerCase().includes(q))),
    );
    const byDept = new Map<string, RoleCard[]>();
    for (const r of matches) {
      const key = r.department ?? OTHER;
      byDept.set(key, [...(byDept.get(key) ?? []), r]);
    }
    return departments.map(([name]) => [name, byDept.get(name) ?? []] as const).filter(([, list]) => list.length > 0);
  }, [roles, departments, department, workplace, q]);

  const shown = groups.reduce((n, [, list]) => n + list.length, 0);
  const filtered = Boolean(q || department || workplace);
  const clear = () => {
    setQuery("");
    setDepartment("");
    setWorkplace("");
  };

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search roles</span>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-stone-400">
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.6" />
            <path d="m13.5 13.5 3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title, team or location"
            className="h-11 w-full rounded-lg border border-stone-300 bg-white pr-3 pl-10 text-[0.9375rem] shadow-sm outline-none transition placeholder:text-stone-400 focus:border-(--accent) focus:ring-3 focus:ring-(--accent)/15"
          />
        </label>
        <label>
          <span className="sr-only">Workplace</span>
          <select
            value={workplace}
            onChange={(e) => setWorkplace(e.target.value)}
            className="h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm shadow-sm outline-none focus:border-(--accent) focus:ring-3 focus:ring-(--accent)/15 sm:w-44"
          >
            {WORKPLACES.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {departments.length > 1 && (
        <div role="group" aria-label="Filter by team" className="mt-4 flex flex-wrap gap-2">
          {[["", roles.length] as const, ...departments].map(([name, count]) => {
            const on = department === name;
            return (
              <button
                key={name || "all"}
                type="button"
                aria-pressed={on}
                onClick={() => setDepartment(on && name ? "" : name)}
                className={cx(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition",
                  on ? "bg-(--accent) text-white shadow-sm" : "bg-white text-stone-700 ring-1 ring-stone-200 hover:ring-stone-300",
                )}
              >
                {name || "All teams"}
                <span className={cx("text-xs tabular-nums", on ? "text-white/80" : "text-stone-400")}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      <p className="mt-6 text-sm text-stone-500" aria-live="polite">
        {filtered ? `${shown} of ${roles.length} roles` : `${roles.length} open ${roles.length === 1 ? "role" : "roles"}`}
      </p>

      {shown === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
          <p className="font-medium text-stone-900">No roles match those filters</p>
          <button type="button" onClick={clear} className="mt-2 text-sm font-medium text-(--accent) hover:underline">
            Clear filters
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-8">
          {groups.map(([name, list]) => (
            <section key={name} aria-labelledby={`dept-${name}`}>
              {groups.length > 1 && (
                <h2 id={`dept-${name}`} className="mb-3 text-xs font-semibold tracking-wide text-stone-500 uppercase">
                  {name}
                </h2>
              )}
              <ul className="stagger divide-y divide-stone-100 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
                {list.map((role) => (
                  <li key={role.id} className="animate-fade-up">
                    <Link
                      href={`/jobs/${orgSlug}/${role.slug}`}
                      className="group flex items-center justify-between gap-4 px-5 py-4 transition hover:bg-stone-50"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-medium text-stone-900 transition group-hover:text-(--accent)">
                          <span className="truncate">{role.title}</span>
                          {role.isNew && (
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                              New
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-sm text-stone-500">
                          {[...role.meta, role.salary].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                        className="size-4 shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-(--accent)"
                      >
                        <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
