"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Alert, Field } from "@/components/auth/form";
import { Dialog } from "@/components/dashboard/dialog";
import { buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A button for something drastic: opens a dialog that asks you to type a name first. */
export function TypedConfirm({
  label,
  pendingLabel,
  title,
  description,
  phrase,
  action,
  children,
  className,
}: {
  label: string;
  pendingLabel: string;
  title: string;
  description?: ReactNode;
  /** What to type, in any case. */
  phrase: string;
  /** Gets what was typed. Redirects when it worked, or returns an error. */
  action: (typed: string) => Promise<{ error?: string } | void>;
  children?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const confirmed = same(typed, phrase);

  return (
    <>
      <button type="button" className={cx(buttonClass.danger, className)} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Dialog
        open={open}
        onClose={() => {
          if (pending) return;
          setOpen(false);
          setTyped("");
          setError(null);
        }}
        title={title}
        description={description}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirmed || pending) return;
            setError(null);
            start(async () => {
              const res = await action(typed);
              if (res?.error) setError(res.error);
            });
          }}
          className="space-y-4"
        >
          {children && <div className="space-y-3 text-sm leading-6 text-stone-700">{children}</div>}
          {error && <Alert>{error}</Alert>}
          <Field
            label={`Type “${phrase}” to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            data-autofocus
          />
          <div className="flex justify-end">
            <button type="submit" disabled={!confirmed || pending} className={cx(buttonClass.danger, "disabled:cursor-not-allowed disabled:opacity-50")}>
              {pending ? pendingLabel : label}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
