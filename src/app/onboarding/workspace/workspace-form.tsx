"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { track } from "@/lib/analytics";
import { Alert, Field, SubmitButton, inputClass } from "@/components/auth/form";
import { cx } from "@/components/marketing/ui";
import { isReservedSlug, slugProblem, slugify } from "@/lib/auth/onboarding";
import { workspaceSchema, type WorkspaceInput } from "@/lib/auth/schemas";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { checkSlug, createWorkspace } from "../actions";

type Availability = "idle" | "checking" | "available" | "taken";

export function WorkspaceForm({ host }: { host: string }) {
  const [formError, setFormError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<Availability>("idle");
  const [takenMessage, setTakenMessage] = useState<string | null>(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const requestId = useRef(0);

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<WorkspaceInput>({
    resolver: zodResolver(workspaceSchema),
    defaultValues: { name: "", slug: "" },
    mode: "onTouched",
  });
  const [name, slug] = useWatch({ control, name: ["name", "slug"] });

  // Debounced server-side availability check whenever the slug is valid.
  useEffect(() => {
    // Also outdates a check still running for the previous address.
    const id = ++requestId.current;
    if (!slug || slugProblem(slug)) return;
    const timer = setTimeout(async () => {
      setAvailability("checking");
      const res = await checkSlug(slug);
      if (id !== requestId.current) return;
      setAvailability(res.available ? "available" : "taken");
      setTakenMessage(res.available ? null : (res.message ?? "That address is taken."));
    }, 350);
    return () => clearTimeout(timer);
  }, [slug]);

  const nameField = register("name", {
    onChange: (e) => {
      if (!slugEdited) {
        setValue("slug", slugify(e.target.value), { shouldValidate: Boolean(errors.slug) });
        setAvailability("idle");
      }
    },
  });
  const slugField = register("slug", {
    onChange: () => {
      setSlugEdited(true);
      setAvailability("idle");
    },
  });
  // Clean what's typed in the box itself (not just the stored value), so the
  // visible address always matches the one that will be saved.
  const onSlugChange: typeof slugField.onChange = (e) => {
    const input = e.target as HTMLInputElement;
    const cleaned = input.value.toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (cleaned !== input.value) input.value = cleaned;
    return slugField.onChange(e);
  };

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    if (availability === "taken") {
      setError("slug", { type: "server", message: takenMessage ?? "That address is taken." }, { shouldFocus: true });
      return;
    }
    const res = await createWorkspace(values).catch((error: unknown) => {
      // Success is a redirect to the next step, which rejects the action's promise.
      if (String((error as { digest?: string })?.digest).includes("/onboarding/team")) track("workspace_created");
      throw error;
    });
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
  });

  const slugError =
    errors.slug?.message ??
    (slug && isReservedSlug(slug) ? slugProblem(slug) : availability === "taken" ? takenMessage : null);

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {formError && <Alert>{formError}</Alert>}

      <Field
        label="Company name"
        autoComplete="organization"
        placeholder="Harbor Labs"
        autoFocus
        error={errors.name?.message}
        {...nameField}
      />

      <div>
        <label htmlFor="slug" className="text-sm font-medium text-stone-800">
          Careers page address
        </label>
        <div
          className={cx(
            inputClass,
            "mt-1.5 flex items-center focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-100",
            slugError ? "border-rose-400" : "border-stone-300",
          )}
        >
          <span className="text-sm whitespace-nowrap text-stone-500 select-none">{host}/jobs/</span>
          <input
            id="slug"
            maxLength={63}
            spellCheck={false}
            autoCapitalize="off"
            aria-invalid={slugError ? true : undefined}
            aria-describedby="slug-status"
            className="h-full min-w-0 flex-1 bg-transparent text-[0.9375rem] text-stone-900 outline-none"
            {...slugField}
            onChange={onSlugChange}
          />
        </div>
        <p id="slug-status" aria-live="polite" className="mt-1.5 min-h-5 text-sm">
          {slugError ? (
            <span className="text-rose-600">{slugError}</span>
          ) : availability === "checking" ? (
            <span className="text-stone-500">Checking availability…</span>
          ) : availability === "available" ? (
            <span className="text-emerald-700">✓ Available. Your open roles will be listed here.</span>
          ) : (
            <span className="text-stone-500">Where candidates will find your open roles. It can&apos;t be changed later.</span>
          )}
        </p>
      </div>

      {name && slug && !slugError && (
        <div className="rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200">
          <p className="text-xs font-medium tracking-wide text-stone-500 uppercase">Preview</p>
          <p className="mt-2 font-semibold text-stone-900">Careers at {name}</p>
          <p className="mt-0.5 truncate font-mono text-xs text-stone-500">
            {host}/jobs/{slug}
          </p>
        </div>
      )}

      <SubmitButton pending={isSubmitting} pendingLabel="Creating workspace…">
        Create workspace
      </SubmitButton>
    </form>
  );
}
