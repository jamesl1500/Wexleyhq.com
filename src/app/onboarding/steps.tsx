"use client";

import { usePathname } from "next/navigation";
import { Check, cx } from "@/components/marketing/ui";

const STEPS = [
  { href: "/onboarding", label: "About you" },
  { href: "/onboarding/workspace", label: "Workspace" },
  { href: "/onboarding/team", label: "Your team" },
];

export function OnboardingSteps() {
  const pathname = usePathname();
  const current = Math.max(0, STEPS.findIndex((s) => s.href === pathname));
  return (
    <nav aria-label="Setup progress">
      <ol className="flex items-center gap-2 sm:gap-3">
        {STEPS.map((step, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={step.href} className="flex items-center gap-2 sm:gap-3">
              {i > 0 && <span className={cx("h-px w-4 sm:w-8", done || active ? "bg-brand-400" : "bg-stone-300")} />}
              <span className="flex items-center gap-2" aria-current={active ? "step" : undefined}>
                <span
                  className={cx(
                    "flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                    done && "bg-brand-600 text-white",
                    active && "bg-brand-100 text-brand-700 ring-2 ring-brand-500",
                    !done && !active && "bg-stone-200 text-stone-500",
                  )}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className={cx("hidden text-sm sm:inline", active ? "font-medium text-stone-900" : "text-stone-500")}>
                  {step.label}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
