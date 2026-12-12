import { cx } from "./ui";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cx("size-7", className)}>
      <rect width="32" height="32" rx="5" className="fill-brand-600" />
      <path
        d="M7.5 10.5 11 22l5-9 5 9 3.5-11.5"
        fill="none"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className={cx("font-heading text-xl font-semibold tracking-[-0.02em]", inverse ? "text-white" : "text-stone-950")}>
        Wexley
      </span>
    </span>
  );
}
