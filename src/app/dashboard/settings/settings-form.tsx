"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert, Field, SubmitButton } from "@/components/auth/form";
import { orgSettingsSchema, type OrgSettingsInput } from "@/lib/dashboard/schemas";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { updateWorkspace } from "../actions/workspace";

export function SettingsForm({ name }: { name: string }) {
  const [status, setStatus] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting, isDirty },
    reset,
  } = useForm<OrgSettingsInput>({ resolver: zodResolver(orgSettingsSchema), defaultValues: { name } });

  const onSubmit = handleSubmit(async (values) => {
    setStatus(null);
    const res = await updateWorkspace(values);
    if (applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setStatus({ tone: "error", text: res.error });
    else {
      reset(values);
      setStatus({ tone: "success", text: "Saved." });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {status && <Alert tone={status.tone}>{status.text}</Alert>}
      <Field label="Company name" hint="Shown on your careers page and job postings." error={errors.name?.message} {...register("name")} />
      <div className="flex justify-end">
        <SubmitButton pending={isSubmitting} pendingLabel="Saving…" className="sm:w-auto" variant={isDirty ? "primary" : "secondary"}>
          Save
        </SubmitButton>
      </div>
    </form>
  );
}
