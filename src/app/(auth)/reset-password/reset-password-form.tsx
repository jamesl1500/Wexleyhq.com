"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, PasswordField, SubmitButton } from "@/components/auth/form";
import { resetPasswordSchema, type ResetPasswordInput } from "@/lib/auth/schemas";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { updatePassword } from "../actions";

export function ResetPasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirm: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const res = await updatePassword(values);
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
  });

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      {formError && (
        <Alert>
          {formError}{" "}
          <Link href="/forgot-password" className="font-medium underline underline-offset-2">
            Request a new link
          </Link>
        </Alert>
      )}
      <PasswordField
        label="New password"
        autoComplete="new-password"
        autoFocus
        showStrength
        error={errors.password?.message}
        {...register("password")}
      />
      <PasswordField
        label="Confirm new password"
        autoComplete="new-password"
        error={errors.confirm?.message}
        {...register("confirm")}
      />
      <SubmitButton pending={isSubmitting} pendingLabel="Saving…">
        Save password and continue
      </SubmitButton>
    </form>
  );
}
