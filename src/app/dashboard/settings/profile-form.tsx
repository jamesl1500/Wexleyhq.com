"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { Alert, Field, SubmitButton } from "@/components/auth/form";
import { Dialog } from "@/components/dashboard/dialog";
import { useToast } from "@/components/dashboard/toast";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { HIRING_ROLES } from "@/lib/auth/onboarding";
import { profileSettingsSchema, type ProfileSettingsInput } from "@/lib/dashboard/settings";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { leaveWorkspace, updateProfile } from "../actions/workspace";

export function ProfileForm({ fullName, hiringRole, email }: { fullName: string; hiringRole: string; email: string }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileSettingsInput>({ resolver: zodResolver(profileSettingsSchema), defaultValues: { fullName, hiringRole } });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    const res = await updateProfile(values);
    if (applyServerErrors(res.fieldErrors, setFieldError)) return;
    if (res.error) setError(res.error);
    else {
      reset(values);
      toast.show({ message: "Profile saved" });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {error && <Alert>{error}</Alert>}
      <Field label="Full name" autoComplete="name" error={errors.fullName?.message} {...register("fullName")} />
      <div>
        <label htmlFor="hiring-role" className="text-sm font-medium text-stone-800">
          What you do
        </label>
        <select
          id="hiring-role"
          className={cx(selectClass, "mt-1.5 h-11 w-full", errors.hiringRole && "border-rose-400")}
          aria-invalid={errors.hiringRole ? true : undefined}
          {...register("hiringRole")}
        >
          <option value="" disabled>
            Choose one…
          </option>
          {HIRING_ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
        {errors.hiringRole && <p className="mt-1.5 text-sm text-rose-600">{errors.hiringRole.message}</p>}
      </div>
      <div>
        <p className="text-sm font-medium text-stone-800">Email</p>
        <p className="mt-1.5 text-sm text-stone-600">{email}</p>
      </div>
      <div className="flex items-center justify-end gap-3">
        {isDirty && <span className="animate-fade-in text-xs text-stone-500">Unsaved changes</span>}
        <SubmitButton pending={isSubmitting} pendingLabel="Saving…" className="sm:w-auto" variant={isDirty ? "primary" : "secondary"}>
          Save profile
        </SubmitButton>
      </div>
    </form>
  );
}

export function LeaveWorkspace({ orgName }: { orgName: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const confirmed = typed.trim().toLowerCase() === orgName.trim().toLowerCase();

  return (
    <>
      <button type="button" className={cx(buttonClass.danger, "mt-4")} onClick={() => setOpen(true)}>
        Leave workspace
      </button>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setTyped("");
          setError(null);
        }}
        title={`Leave ${orgName}?`}
        description="You'll lose access to its jobs, candidates and interviews. An admin can invite you back."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!confirmed) return;
            setError(null);
            start(async () => {
              const res = await leaveWorkspace();
              if (res?.error) setError(res.error);
            });
          }}
          className="space-y-4"
        >
          {error && <Alert>{error}</Alert>}
          <Field
            label={`Type “${orgName}” to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            data-autofocus
          />
          <div className="flex justify-end">
            <button type="submit" disabled={!confirmed || pending} className={cx(buttonClass.danger, "disabled:cursor-not-allowed disabled:opacity-50")}>
              {pending ? "Leaving…" : "Leave workspace"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
