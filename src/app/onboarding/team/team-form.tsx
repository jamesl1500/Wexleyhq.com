"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { Alert, SubmitButton, inputClass } from "@/components/auth/form";
import { ButtonLink, cx } from "@/components/marketing/ui";
import { track } from "@/lib/analytics";
import { INVITE_ROLES } from "@/lib/auth/onboarding";
import { UPGRADE_NOTE } from "@/lib/billing/plans";
import { inviteSchema, type InviteInput } from "@/lib/auth/schemas";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { inviteTeam, type InviteResult } from "../actions";

const roleLabel = (value: string) => INVITE_ROLES.find((r) => r.value === value)?.label ?? value;
const blankRow = { email: "", role: "recruiter" };

/** allowInterviewer is false on Starter, where the interviewer role needs an upgrade. */
export function TeamForm({ allowInterviewer = true }: { allowInterviewer?: boolean }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [invites, setInvites] = useState<InviteResult["invites"]>();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { invites: [blankRow, blankRow, blankRow] },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "invites" });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const res = await inviteTeam(values);
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
    else if (res.invites) {
      track("team_invited", { count: res.invites.length });
      setInvites(res.invites);
    }
  });

  if (invites?.length) return <InviteLinks invites={invites} />;

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {formError && <Alert>{formError}</Alert>}

      <div className="space-y-3">
        <div className="hidden grid-cols-[1fr_11rem_2rem] gap-3 text-sm font-medium text-stone-800 sm:grid">
          <span>Email</span>
          <span>Role</span>
          <span aria-hidden="true" />
        </div>
        {fields.map((field, i) => {
          const error = errors.invites?.[i]?.email?.message;
          return (
            <div key={field.id}>
              <div className="grid grid-cols-[1fr_2rem] gap-2 sm:grid-cols-[1fr_11rem_2rem] sm:gap-3">
                <input
                  type="email"
                  placeholder="teammate@company.com"
                  aria-label={`Teammate ${i + 1} email`}
                  aria-invalid={error ? true : undefined}
                  className={cx(
                    inputClass,
                    "col-start-1 row-start-1",
                    error ? "border-rose-400" : "border-stone-300",
                  )}
                  {...register(`invites.${i}.email`)}
                />
                <select
                  aria-label={`Teammate ${i + 1} role`}
                  className={cx(inputClass, "col-start-1 row-start-2 border-stone-300 sm:col-start-2 sm:row-start-1")}
                  {...register(`invites.${i}.role`)}
                >
                  {INVITE_ROLES.map((r) => {
                    const locked = r.value === "interviewer" && !allowInterviewer;
                    return (
                      <option key={r.value} value={r.value} disabled={locked}>
                        {locked ? `${r.label} (${UPGRADE_NOTE})` : r.label}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  disabled={fields.length === 1}
                  aria-label={`Remove teammate ${i + 1}`}
                  className="col-start-2 row-start-1 flex size-11 items-center justify-center self-start rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:invisible sm:col-start-3"
                >
                  <svg viewBox="0 0 16 16" className="size-4" fill="none" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
              {error && <p className="mt-1 text-sm text-rose-600">{error}</p>}
            </div>
          );
        })}
        {fields.length < 20 && (
          <button
            type="button"
            onClick={() => append(blankRow)}
            className="text-sm font-medium text-brand-700 hover:text-brand-800"
          >
            + Add another
          </button>
        )}
      </div>

      <details className="rounded-xl bg-stone-50 p-4 text-sm ring-1 ring-stone-200">
        <summary className="cursor-pointer font-medium text-stone-800">What can each role do?</summary>
        <dl className="mt-3 space-y-2">
          {INVITE_ROLES.map((r) => (
            <div key={r.value} className="flex gap-2">
              <dt className="w-32 shrink-0 font-medium text-stone-900">{r.label}</dt>
              <dd className="text-stone-600">
                {r.description}
                {r.value === "interviewer" && !allowInterviewer && ` (${UPGRADE_NOTE})`}
              </dd>
            </div>
          ))}
        </dl>
      </details>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/dashboard?welcome=1" className="text-center text-sm font-medium text-stone-500 hover:text-stone-900">
          Skip for now
        </Link>
        <SubmitButton pending={isSubmitting} pendingLabel="Creating invites…" className="sm:w-auto">
          Send invites
        </SubmitButton>
      </div>
    </form>
  );
}

function InviteLinks({ invites }: { invites: NonNullable<InviteResult["invites"]> }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (url: string) => {
    await navigator.clipboard.writeText(url);
    setCopied(url);
    setTimeout(() => setCopied((c) => (c === url ? null : c)), 2000);
  };

  return (
    <div className="space-y-6">
      <Alert tone="success">
        {invites.length === 1 ? "Invitation sent." : `${invites.length} invitations sent.`} Each person gets an email,
        and you can also share their link directly. Links work for 14 days, only for that email address.
      </Alert>
      <ul className="divide-y divide-stone-100 rounded-xl ring-1 ring-stone-200">
        {invites.map((inv) => (
          <li key={inv.email} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-stone-900">{inv.email}</p>
              <p className="text-xs text-stone-500">{roleLabel(inv.role)}</p>
            </div>
            <button
              type="button"
              onClick={() => copy(inv.url)}
              className="shrink-0 rounded-md px-3 py-1.5 text-sm font-medium text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-50"
            >
              {copied === inv.url ? "Copied ✓" : "Copy link"}
            </button>
          </li>
        ))}
      </ul>
      <ButtonLink href="/dashboard?welcome=1" className="w-full">
        Go to your dashboard
      </ButtonLink>
    </div>
  );
}
