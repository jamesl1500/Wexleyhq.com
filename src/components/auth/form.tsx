"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cx } from "@/components/marketing/ui";

export const inputClass =
  "block h-11 w-full rounded-lg border bg-white px-3.5 text-[0.9375rem] text-stone-900 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-100 disabled:bg-stone-50 disabled:text-stone-500";

export function Field({
  label,
  error,
  hint,
  className,
  labelAside,
  ...input
}: ComponentProps<"input"> & { label: string; error?: string; hint?: ReactNode; labelAside?: ReactNode }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-stone-800">
          {label}
        </label>
        {labelAside}
      </div>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cx(inputClass, "mt-1.5", error ? "border-rose-400" : "border-stone-300")}
        {...input}
      />
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-stone-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Rough strength estimate for feedback only; Supabase enforces the real policy. */
function strength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!pw) return { score: 0, label: "" };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length < 8) score = Math.min(score, 1);
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];
  return { score: score as 0 | 1 | 2 | 3 | 4, label: labels[score] };
}

export function PasswordField({
  label = "Password",
  error,
  showStrength = false,
  labelAside,
  onChange,
  ...input
}: Omit<ComponentProps<"input">, "type"> & {
  label?: string;
  error?: string;
  showStrength?: boolean;
  labelAside?: ReactNode;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");
  const s = strength(value);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-stone-800">
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : showStrength ? `${id}-strength` : undefined}
          className={cx(inputClass, "pr-16", error ? "border-rose-400" : "border-stone-300")}
          {...input}
          onChange={(e) => {
            setValue(e.target.value);
            onChange?.(e);
          }}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 px-3.5 text-xs font-medium text-stone-500 hover:text-stone-900"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-rose-600">
          {error}
        </p>
      ) : showStrength ? (
        <div id={`${id}-strength`} className="mt-2" aria-live="polite">
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((n) => (
              <span
                key={n}
                className={cx(
                  "h-1 flex-1 rounded-full transition-colors",
                  n <= s.score
                    ? s.score <= 1
                      ? "bg-rose-400"
                      : s.score === 2
                        ? "bg-amber-400"
                        : "bg-emerald-500"
                    : "bg-stone-200",
                )}
              />
            ))}
          </div>
          <p className="mt-1.5 text-xs text-stone-500">
            {value ? `${s.label}. ` : ""}Use at least 8 characters. A short phrase works well.
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingLabel,
  className,
  variant = "primary",
  pending: pendingProp,
}: {
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  variant?: "primary" | "secondary";
  /** From react-hook-form's formState.isSubmitting. Falls back to the enclosing <form action>'s status. */
  pending?: boolean;
}) {
  const status = useFormStatus();
  const pending = pendingProp ?? status.pending;
  return (
    <button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={cx(
        "flex h-11 w-full items-center justify-center gap-2 rounded-lg px-5 text-[0.9375rem] font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-70",
        variant === "primary"
          ? "bg-brand-600 text-white shadow-sm hover:bg-brand-700 focus-visible:outline-brand-600"
          : "bg-white text-stone-900 ring-1 ring-stone-300 ring-inset hover:bg-stone-50 focus-visible:outline-stone-900",
        className,
      )}
    >
      {pending && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {pending ? (pendingLabel ?? children) : children}
    </button>
  );
}

export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-lg px-3.5 py-3 text-sm leading-6 ring-1",
        tone === "error" && "bg-rose-50 text-rose-800 ring-rose-200",
        tone === "success" && "bg-emerald-50 text-emerald-800 ring-emerald-200",
        tone === "info" && "bg-brand-50 text-brand-900 ring-brand-200",
      )}
    >
      {children}
    </div>
  );
}

export function Divider({ children }: { children: ReactNode }) {
  return (
    <div className="relative my-6 flex items-center" role="separator">
      <span className="h-px flex-1 bg-stone-200" />
      <span className="px-3 text-xs font-medium tracking-wide text-stone-400 uppercase">{children}</span>
      <span className="h-px flex-1 bg-stone-200" />
    </div>
  );
}
