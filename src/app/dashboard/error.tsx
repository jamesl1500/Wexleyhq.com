"use client";

import { buttonClass } from "@/components/dashboard/ui";

export default function DashboardError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div role="alert" className="py-20 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-950">Something went wrong</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-stone-600">
        We couldn&apos;t load this page. It&apos;s usually temporary, so try again.
      </p>
      <button type="button" onClick={() => retry()} className={`${buttonClass.primary} mt-6`}>
        Try again
      </button>
    </div>
  );
}
