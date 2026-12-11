import type { ReactNode } from "react";
import { Check, cx } from "./ui";

/**
 * Product illustrations built from HTML so they stay crisp, load instantly and
 * never drift from the brand palette. All people and companies are fictional.
 */

export function Window({
  children,
  url,
  className,
}: {
  children: ReactNode;
  url?: string;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl shadow-stone-900/10 ring-1 ring-stone-900/5",
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b border-stone-100 bg-stone-50/80 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-stone-300" />
        <span className="size-2.5 rounded-full bg-stone-300" />
        <span className="size-2.5 rounded-full bg-stone-300" />
        {url && (
          <span className="ml-3 min-w-0 truncate rounded-md bg-white px-3 py-0.5 font-mono text-[11px] text-stone-500 ring-1 ring-stone-200">
            {url}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
  const hues = ["bg-brand-100 text-brand-800", "bg-amber-100 text-amber-800", "bg-emerald-100 text-emerald-800", "bg-sky-100 text-sky-800", "bg-rose-100 text-rose-800"];
  const hue = hues[name.length % hues.length];
  return (
    <span className={cx("flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold", hue, className)}>
      {initials}
    </span>
  );
}

export function AiBadge({ children = "From your resume" }: { children?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 ring-1 ring-brand-200">
      <svg viewBox="0 0 12 12" className="size-2.5" aria-hidden="true">
        <path d="M6 0l1.4 4.6L12 6l-4.6 1.4L6 12l-1.4-4.6L0 6l4.6-1.4z" fill="currentColor" />
      </svg>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Pipeline board
// ---------------------------------------------------------------------------

const pipeline: { stage: string; count: number; people: { name: string; meta: string; tag?: string }[] }[] = [
  {
    stage: "Applied",
    count: 48,
    people: [
      { name: "Priya Raman", meta: "6 yrs · Platform eng.", tag: "New" },
      { name: "Marcus Chen", meta: "4 yrs · Backend" },
      { name: "Ana Souza", meta: "8 yrs · Infra" },
    ],
  },
  {
    stage: "Screen",
    count: 12,
    people: [
      { name: "Jonah Weiss", meta: "Recruiter call · Thu" },
      { name: "Leah Okafor", meta: "Recruiter call · Fri" },
    ],
  },
  {
    stage: "Interview",
    count: 5,
    people: [
      { name: "Sam Patel", meta: "Onsite · 3 of 4 scorecards", tag: "Feedback due" },
      { name: "Eli Novak", meta: "Technical · Mon" },
    ],
  },
  {
    stage: "Offer",
    count: 1,
    people: [{ name: "Hana Ito", meta: "Offer sent · 2d ago" }],
  },
];

export function PipelineMock({ className }: { className?: string }) {
  return (
    <Window url="app.wexleyhq.com/jobs/senior-platform-engineer" className={className}>
      <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3.5">
        <div>
          <p className="text-sm font-semibold text-stone-900">Senior Platform Engineer</p>
          <p className="text-xs text-stone-500">Engineering · Remote (US) · 66 candidates</p>
        </div>
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200">
          Open
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 bg-stone-50/60 p-4 sm:grid-cols-4">
        {pipeline.map((col) => (
          <div key={col.stage} className="min-w-0">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-xs font-semibold text-stone-700">{col.stage}</p>
              <span className="rounded-full bg-stone-200/70 px-1.5 text-[11px] text-stone-600">{col.count}</span>
            </div>
            <div className="space-y-2">
              {col.people.map((p) => (
                <div key={p.name} className="rounded-lg border border-stone-200 bg-white p-2.5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Avatar name={p.name} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-stone-900">{p.name}</p>
                      <p className="truncate text-[11px] text-stone-500">{p.meta}</p>
                    </div>
                  </div>
                  {p.tag && (
                    <span
                      className={cx(
                        "mt-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium",
                        p.tag === "New" ? "bg-brand-50 text-brand-700" : "bg-amber-50 text-amber-700",
                      )}
                    >
                      {p.tag}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Window>
  );
}

// ---------------------------------------------------------------------------
// Careers page
// ---------------------------------------------------------------------------

const roles = [
  { title: "Senior Platform Engineer", meta: "Engineering · Remote (US) · Full-time" },
  { title: "Product Designer", meta: "Design · New York · Hybrid · Full-time" },
  { title: "Account Executive, Mid-Market", meta: "Sales · Austin · On-site · Full-time" },
  { title: "Customer Support Specialist", meta: "Support · Remote · Full-time" },
];

export function CareersMock({ className }: { className?: string }) {
  return (
    <Window url="wexleyhq.com/jobs/harbor-labs" className={className}>
      <div className="px-6 py-6 sm:px-8">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-md bg-emerald-600 text-xs font-bold text-white">H</span>
          <span className="text-sm font-semibold text-stone-900">Harbor Labs</span>
        </div>
        <p className="mt-5 text-xl font-semibold tracking-tight text-stone-900">Careers at Harbor Labs</p>
        <p className="mt-1 text-sm text-stone-500">4 open roles</p>
        <ul className="mt-5 divide-y divide-stone-100 rounded-xl border border-stone-200">
          {roles.map((r) => (
            <li key={r.title} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-stone-900">{r.title}</p>
                <p className="truncate text-xs text-stone-500">{r.meta}</p>
              </div>
              <span className="text-stone-300" aria-hidden="true">
                →
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Window>
  );
}

// ---------------------------------------------------------------------------
// Scorecard
// ---------------------------------------------------------------------------

const criteria = [
  { name: "System design", score: 4 },
  { name: "Debugging & operations", score: 3 },
  { name: "Communication", score: 4 },
  { name: "Collaboration", score: 3 },
];

export function ScorecardMock({ className }: { className?: string }) {
  return (
    <Window className={className}>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Avatar name="Sam Patel" className="size-9 text-xs" />
            <div>
              <p className="text-sm font-semibold text-stone-900">Sam Patel</p>
              <p className="text-xs text-stone-500">Technical interview · Scorecard</p>
            </div>
          </div>
          <span className="rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-600">Submitted</span>
        </div>
        <div className="mt-5 space-y-3">
          {criteria.map((c) => (
            <div key={c.name} className="flex items-center justify-between gap-4">
              <p className="text-sm text-stone-700">{c.name}</p>
              <div className="flex gap-1" aria-label={`${c.score} out of 4`}>
                {[1, 2, 3, 4].map((n) => (
                  <span
                    key={n}
                    className={cx("h-2 w-7 rounded-full", n <= c.score ? "bg-brand-500" : "bg-stone-200")}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-5 rounded-lg bg-stone-50 p-3 text-xs leading-5 text-stone-600">
          <span className="font-medium text-stone-900">Evidence: </span>
          Walked through a queue-based design for the ingestion service and called out back-pressure without
          prompting.
        </div>
        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-stone-500">Overall recommendation</p>
          <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            Yes
          </span>
        </div>
      </div>
    </Window>
  );
}

// ---------------------------------------------------------------------------
// Application review (what recruiters see after submission)
// ---------------------------------------------------------------------------

const reviewFields = [
  { label: "Email", value: "priya.raman@example.com", ai: true },
  { label: "Location", value: "Denver, CO", ai: true },
  { label: "LinkedIn", value: "linkedin.com/in/priyaraman", ai: true },
  { label: "Years with Kubernetes", value: "5 years", ai: true },
  { label: "Why Harbor Labs?", value: "I've followed your work on…", ai: false },
];

export function ApplicationMock({ className }: { className?: string }) {
  return (
    <Window className={className}>
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <Avatar name="Priya Raman" className="size-9 text-xs" />
          <div>
            <p className="text-sm font-semibold text-stone-900">Priya Raman</p>
            <p className="text-xs text-stone-500">Applied 4 min ago · Senior Platform Engineer</p>
          </div>
        </div>
        <dl className="mt-5 divide-y divide-stone-100 rounded-xl border border-stone-200">
          {reviewFields.map((f) => (
            <div key={f.label} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
              <dt className="text-xs text-stone-500">{f.label}</dt>
              <dd className="flex items-center gap-2 text-right text-xs font-medium text-stone-900">
                <span className="truncate">{f.value}</span>
                {f.ai ? (
                  <span title="Kept from resume" className="text-brand-500">
                    <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
                      <path d="M6 0l1.4 4.6L12 6l-4.6 1.4L6 12l-1.4-4.6L0 6l4.6-1.4z" fill="currentColor" />
                    </svg>
                  </span>
                ) : (
                  <span className="size-3" />
                )}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-stone-500">
          <span className="text-brand-500">✦</span> 4 fields kept from resume · 1 written by candidate
        </p>
      </div>
    </Window>
  );
}

// ---------------------------------------------------------------------------
// Roles & permissions
// ---------------------------------------------------------------------------

const roleRows: { role: string; access: [boolean, boolean, boolean] }[] = [
  { role: "Owner / Admin", access: [true, true, true] },
  { role: "Recruiter", access: [true, true, false] },
  { role: "Hiring manager", access: [true, true, false] },
  { role: "Interviewer", access: [false, true, false] },
];

export function PermissionsMock({ className }: { className?: string }) {
  const cols = ["All org candidates", "Assigned interviews", "Org settings"];
  return (
    <Window className={className}>
      <div className="overflow-x-auto p-5 sm:p-6">
        <p className="text-sm font-semibold text-stone-900">Roles & access</p>
        <table className="mt-4 w-full text-left text-xs">
          <thead>
            <tr className="text-stone-500">
              <th className="pb-2 font-medium">Role</th>
              {cols.map((c) => (
                <th key={c} className="pb-2 text-center font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {roleRows.map((r) => (
              <tr key={r.role}>
                <td className="py-2.5 font-medium text-stone-900">{r.role}</td>
                {r.access.map((a, i) => (
                  <td key={i} className="py-2.5 text-center">
                    {a ? (
                      <Check className="mx-auto size-4 text-brand-600" />
                    ) : (
                      <span className="text-stone-300">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Window>
  );
}
