"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { track } from "@/lib/analytics";
import { Alert, inputClass } from "@/components/auth/form";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { INVITE_ROLES } from "@/lib/auth/onboarding";
import { UPGRADE_NOTE } from "@/lib/billing/plans";
import { ASSIGNABLE_ROLES, ROLE_LABELS, type AssignableRole } from "@/lib/dashboard/permissions";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { changeMemberRole, inviteMember, removeMember, revokeInvite } from "../actions/team";

export function MemberControls({
  userId,
  name,
  role,
  allowInterviewer = true,
}: {
  userId: string;
  name: string;
  role: AssignableRole;
  /** False on Starter. Someone who's already an interviewer keeps the role. */
  allowInterviewer?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(role);

  const run = (fn: () => Promise<{ error?: string }>) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (res.error) setError(res.error);
    });
  };

  const changeRole = (next: AssignableRole) => {
    const before = selected;
    setSelected(next);
    run(async () => {
      const res = await changeMemberRole({ userId, role: next });
      // Refused: show the role they still have, not the one that was picked.
      if (res.error) setSelected(before);
      return res;
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={`role-${userId}`} className="sr-only">
          Role for {name}
        </label>
        <select
          id={`role-${userId}`}
          value={selected}
          disabled={pending}
          className={selectClass}
          onChange={(e) => changeRole(e.target.value as AssignableRole)}
        >
          {ASSIGNABLE_ROLES.map((r) => {
            const locked = r === "interviewer" && !allowInterviewer && role !== "interviewer";
            return (
              <option key={r} value={r} disabled={locked}>
                {locked ? `${ROLE_LABELS[r]} (${UPGRADE_NOTE})` : ROLE_LABELS[r]}
              </option>
            );
          })}
        </select>
        <button
          type="button"
          disabled={pending}
          className={buttonClass.ghost}
          aria-label={`Remove ${name}`}
          onClick={() => {
            if (window.confirm(`Remove ${name} from this workspace? They'll lose access immediately.`)) run(() => removeMember(userId));
          }}
        >
          Remove
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function InviteRowControls({ inviteId, url }: { inviteId: string; url: string }) {
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-1">
      {error && <span className="text-xs text-rose-600">{error}</span>}
      <button
        type="button"
        className={buttonClass.ghost}
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? "Copied ✓" : "Copy link"}
      </button>
      <button
        type="button"
        disabled={pending}
        className={cx(buttonClass.ghost, "text-rose-600")}
        onClick={() =>
          startTransition(async () => {
            const res = await revokeInvite(inviteId);
            if (res.error) setError(res.error);
          })
        }
      >
        Revoke
      </button>
    </div>
  );
}

const inviteFormSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  role: z.enum(INVITE_ROLES.map((r) => r.value) as [string, ...string[]]),
});
type InviteForm = z.input<typeof inviteFormSchema>;

export function InviteForm({ allowInterviewer = true }: { allowInterviewer?: boolean }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ email: string; url: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteForm>({ resolver: zodResolver(inviteFormSchema), defaultValues: { email: "", role: "recruiter" } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setCreated(null);
    const res = await inviteMember(values);
    if (applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
    else if (res.invite) {
      track("team_invited", { count: 1, role: values.role });
      setCreated({ email: res.invite.email, url: res.invite.url });
      reset({ email: "", role: values.role });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      {formError && <Alert>{formError}</Alert>}
      {created && (
        <Alert tone="success">
          We emailed an invitation to {created.email}. You can also share this link with them (it works for 14 days, only
          for that email):
          <span className="mt-1 block font-mono text-xs break-all">{created.url}</span>
        </Alert>
      )}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="flex-1">
          <label htmlFor="invite-email" className="sr-only">
            Email
          </label>
          <input
            id="invite-email"
            type="email"
            placeholder="teammate@company.com"
            aria-invalid={errors.email ? true : undefined}
            className={cx(inputClass, "h-9! text-sm!", errors.email ? "border-rose-400" : "border-stone-300")}
            {...register("email")}
          />
          {errors.email && <p className="mt-1 text-sm text-rose-600">{errors.email.message}</p>}
        </div>
        <label htmlFor="invite-role" className="sr-only">
          Role
        </label>
        <select id="invite-role" className={selectClass} {...register("role")}>
          {INVITE_ROLES.map((r) => {
            const locked = r.value === "interviewer" && !allowInterviewer;
            return (
              <option key={r.value} value={r.value} disabled={locked}>
                {locked ? `${r.label} (${UPGRADE_NOTE})` : r.label}
              </option>
            );
          })}
        </select>
        <button type="submit" disabled={isSubmitting} className={buttonClass.primary}>
          {isSubmitting ? "Inviting…" : "Invite"}
        </button>
      </div>
    </form>
  );
}
