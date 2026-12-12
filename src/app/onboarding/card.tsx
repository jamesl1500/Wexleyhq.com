import type { ReactNode } from "react";

export function StepCard({ eyebrow, title, lead, children }: { eyebrow: string; title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <div className="animate-fade-up">
      <p className="font-mono text-xs tracking-[0.16em] text-stone-500 uppercase">{eyebrow}</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-stone-950">{title}</h1>
      <p className="mt-3 leading-7 text-stone-600">{lead}</p>
      <div className="mt-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-stone-200 sm:p-8">{children}</div>
    </div>
  );
}

export function StepSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="animate-pulse">
      <div className="h-4 w-24 rounded bg-stone-200" />
      <div className="mt-3 h-8 w-3/4 rounded bg-stone-200" />
      <div className="mt-4 h-4 w-full rounded bg-stone-100" />
      <div className="mt-8 h-80 rounded-2xl bg-white ring-1 ring-stone-200" />
    </div>
  );
}
