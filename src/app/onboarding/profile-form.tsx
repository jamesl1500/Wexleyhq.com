"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, Field, SubmitButton, inputClass } from "@/components/auth/form";
import { cx } from "@/components/marketing/ui";
import { HIRING_PLANS, HIRING_ROLES } from "@/lib/auth/onboarding";
import { profileSchema, type ProfileInput } from "@/lib/auth/schemas";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { saveProfile } from "./actions";

export function ProfileForm({ defaultName, defaultRole }: { defaultName: string; defaultRole: string }) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: defaultName, hiringRole: defaultRole, hiringPlan: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const res = await saveProfile(values);
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
  });

  return (
    <form onSubmit={onSubmit} className="space-y-7" noValidate>
      {formError && <Alert>{formError}</Alert>}
      <Field label="Your name" autoComplete="name" error={errors.fullName?.message} {...register("fullName")} />

      <fieldset aria-describedby={errors.hiringRole ? "hiring-role-error" : undefined}>
        <legend className="text-sm font-medium text-stone-800">What best describes your role in hiring?</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {HIRING_ROLES.map((r) => (
            <label
              key={r.value}
              className="flex cursor-pointer items-center gap-3 rounded-lg px-3.5 py-3 text-sm text-stone-800 ring-1 ring-stone-300 transition hover:bg-stone-50 has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-500"
            >
              <input type="radio" value={r.value} className="size-4 accent-brand-600" {...register("hiringRole")} />
              {r.label}
            </label>
          ))}
        </div>
        {errors.hiringRole && (
          <p id="hiring-role-error" className="mt-2 text-sm text-rose-600">
            {errors.hiringRole.message}
          </p>
        )}
      </fieldset>

      <div>
        <label htmlFor="hiringPlan" className="text-sm font-medium text-stone-800">
          How many people do you expect to hire in the next year?{" "}
          <span className="font-normal text-stone-400">(optional)</span>
        </label>
        <select id="hiringPlan" className={cx(inputClass, "mt-1.5 border-stone-300")} {...register("hiringPlan")}>
          <option value="">Select…</option>
          {HIRING_PLANS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </div>

      <SubmitButton pending={isSubmitting} pendingLabel="Saving…">
        Continue
      </SubmitButton>
    </form>
  );
}
