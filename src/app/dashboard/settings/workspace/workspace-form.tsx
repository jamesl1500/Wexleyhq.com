"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Alert, Field, SubmitButton } from "@/components/auth/form";
import { useToast } from "@/components/dashboard/toast";
import { selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { INTERVIEW_DURATIONS } from "@/lib/dashboard/schemas";
import { ACCENTS, accentHex, workspaceSettingsSchema, type WorkspaceSettingsInput } from "@/lib/dashboard/settings";
import { DEFAULT_REJECTION_MESSAGE, MESSAGE_PLACEHOLDERS, fillMessage } from "@/lib/dashboard/rejection";
import { MIN_APPLICANTS, type ResponseRecord } from "@/lib/replies";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { updateWorkspaceSettings } from "../../actions/workspace";

type Values = WorkspaceSettingsInput & { defaultInterviewMinutes: string };

/** What the response record says today, so nobody publishes it blind. */
function recordHint(r: ResponseRecord): string {
  const about = "The share of applicants you email back within 14 days, worked out by Wexley. You can show or hide it, but not edit it.";
  if (!r.headline) return `${about} It appears once ${MIN_APPLICANTS} people have had 14 days to hear back; you have ${r.applicants} so far.`;
  return `${about} Right now it says: replies to ${r.headline.percent}% of applicants${r.headline.usually ? `, ${r.headline.usually}` : ""}.`;
}

export function WorkspaceForm({ defaults, record }: { defaults: Values; record: ResponseRecord }) {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    setValue,
    getValues,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(workspaceSettingsSchema) as never, defaultValues: defaults });
  const [name, intro, accent, website, showSalary, showResponseRecord, rejectionMessage] = useWatch({
    control,
    name: ["name", "intro", "accent", "website", "showSalary", "showResponseRecord", "rejectionMessage"],
  });

  const onSubmit = handleSubmit(async () => {
    setError(null);
    const values = getValues();
    const res = await updateWorkspaceSettings(values);
    if (applyServerErrors(res.fieldErrors, setFieldError)) return;
    if (res.error) setError(res.error);
    else {
      reset(values);
      toast.show({ message: "Workspace settings saved" });
    }
  });

  const card = "rounded-xl bg-white p-6 ring-1 ring-stone-200";

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,42rem)_1fr]">
      <div className="space-y-6">
        {error && <Alert>{error}</Alert>}

        <section className={cx(card, "animate-fade-up")}>
          <h2 className="text-sm font-semibold text-stone-950">Company</h2>
          <div className="mt-4 space-y-4">
            <Field label="Company name" hint="Shown on your careers page and job postings." error={errors.name?.message} {...register("name")} />
            <Field
              label="Website"
              placeholder="https://acme.com"
              hint="Linked from your careers page."
              error={errors.website?.message}
              {...register("website")}
            />
          </div>
        </section>

        <section className={cx(card, "animate-fade-up [animation-delay:60ms]")}>
          <h2 className="text-sm font-semibold text-stone-950">Careers page</h2>
          <div className="mt-4 space-y-5">
            <div>
              <label htmlFor="intro" className="text-sm font-medium text-stone-800">
                Introduction
              </label>
              <textarea
                id="intro"
                rows={4}
                placeholder="What you're building, how you work, why people join…"
                className={cx(
                  "mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm leading-6 text-stone-900 shadow-sm outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-100",
                  errors.intro ? "border-rose-400" : "border-stone-300",
                )}
                {...register("intro")}
              />
              <p className={cx("mt-1 text-right text-xs tabular-nums", (intro?.length ?? 0) > 600 ? "text-rose-600" : "text-stone-400")}>
                {intro?.length ?? 0} / 600
              </p>
              {errors.intro && <p className="text-sm text-rose-600">{errors.intro.message}</p>}
            </div>

            <fieldset>
              <legend className="text-sm font-medium text-stone-800">Accent colour</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {ACCENTS.map((a) => {
                  const on = accent === a.value;
                  return (
                    <label key={a.value} className="cursor-pointer" title={a.label}>
                      <input type="radio" value={a.value} className="peer sr-only" {...register("accent")} />
                      <span
                        className={cx(
                          "flex size-9 items-center justify-center rounded-full ring-2 ring-offset-2 transition duration-150 peer-focus-visible:ring-stone-900 hover:scale-110",
                          on ? "scale-110 ring-stone-900" : "ring-transparent",
                        )}
                        style={{ backgroundColor: a.hex }}
                      >
                        {on && (
                          <svg viewBox="0 0 16 16" className="size-4 animate-scale-in text-white" fill="none" aria-hidden="true">
                            <path d="m3.5 8.5 3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                        <span className="sr-only">{a.label}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <Toggle
              label="Show salary ranges on postings"
              hint="Pay transparency increases applications, and it's required by law in several US states."
              checked={!!showSalary}
              onChange={(v) => setValue("showSalary", v, { shouldDirty: true })}
            />
            <Toggle
              label="Show your response record"
              hint={recordHint(record)}
              checked={!!showResponseRecord}
              onChange={(v) => setValue("showResponseRecord", v, { shouldDirty: true })}
            />
          </div>
        </section>

        <section className={cx(card, "animate-fade-up [animation-delay:120ms]")}>
          <h2 className="text-sm font-semibold text-stone-950">Hiring defaults</h2>
          <div className="mt-4">
            <label htmlFor="default-length" className="text-sm font-medium text-stone-800">
              Default interview length
            </label>
            <select id="default-length" className={cx(selectClass, "mt-1.5 h-11 w-full max-w-60")} {...register("defaultInterviewMinutes")}>
              {INTERVIEW_DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d < 60 ? `${d} minutes` : `${d / 60} hour${d > 60 ? "s" : ""}`}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-sm text-stone-500">Pre-selected when anyone schedules an interview.</p>
          </div>
        </section>

        <section className={cx(card, "animate-fade-up [animation-delay:160ms]")}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-stone-950">Rejection email</h2>
              <p className="mt-1 text-sm text-stone-600">
                Sent when you reject someone and choose to email them. It never includes your internal reason.
              </p>
            </div>
            {rejectionMessage?.trim() !== DEFAULT_REJECTION_MESSAGE && (
              <button
                type="button"
                className="shrink-0 text-sm font-medium text-brand-700 hover:underline"
                onClick={() => setValue("rejectionMessage", DEFAULT_REJECTION_MESSAGE, { shouldDirty: true })}
              >
                Use the default
              </button>
            )}
          </div>
          <label htmlFor="rejection-message" className="sr-only">
            Rejection email message
          </label>
          <textarea
            id="rejection-message"
            rows={7}
            maxLength={2000}
            aria-invalid={errors.rejectionMessage ? true : undefined}
            aria-describedby="rejection-message-hint"
            className={cx(selectClass, "mt-4 h-auto w-full py-2.5 pr-3 leading-6")}
            {...register("rejectionMessage")}
          />
          {errors.rejectionMessage && <p className="mt-1 text-sm text-rose-600">{errors.rejectionMessage.message}</p>}
          <p id="rejection-message-hint" className="mt-1.5 text-sm text-stone-500">
            Placeholders: {MESSAGE_PLACEHOLDERS.map((p) => <code key={p} className="mx-0.5 rounded-sm bg-stone-100 px-1 text-xs">{p}</code>)}.
            The email starts with &ldquo;Hi first name,&rdquo; and ends with a link to your other open roles.
          </p>
          <details className="mt-3 text-sm">
            <summary className="font-medium text-stone-700">Preview</summary>
            <div className="mt-2 rounded-lg bg-stone-50 p-4 whitespace-pre-line text-stone-700 ring-1 ring-stone-200">
              {`Hi Ada,\n\n${fillMessage(rejectionMessage?.trim() || DEFAULT_REJECTION_MESSAGE, { firstName: "Ada", jobTitle: "Senior Engineer", company: name || "Your company" })}`}
            </div>
          </details>
        </section>

        <div className="sticky bottom-4 z-10 flex items-center justify-end gap-3">
          {isDirty && (
            <span className="animate-fade-in rounded-full bg-white px-3 py-1 text-xs text-stone-600 shadow-sm ring-1 ring-stone-200">
              Unsaved changes
            </span>
          )}
          <SubmitButton pending={isSubmitting} pendingLabel="Saving…" className="shadow-lg sm:w-auto" variant={isDirty ? "primary" : "secondary"}>
            Save changes
          </SubmitButton>
        </div>
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-6 animate-fade-up [animation-delay:180ms]">
          <p className="mb-2 text-xs font-medium tracking-wide text-stone-500 uppercase">Live preview</p>
          <div className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-stone-200">
            <div className="h-1.5 transition-colors duration-300" style={{ backgroundColor: accentHex(accent) }} />
            <div className="p-5">
              <p className="text-lg font-semibold tracking-tight text-stone-900">Careers at {name || "your company"}</p>
              {website && <p className="mt-0.5 truncate text-xs transition-colors duration-300" style={{ color: accentHex(accent) }}>{website.replace(/^https?:\/\//, "")} ↗</p>}
              <p className="mt-3 line-clamp-5 text-sm leading-6 whitespace-pre-line text-stone-600">
                {intro || "Your introduction appears here."}
              </p>
              <div className="mt-4 space-y-2">
                {["Senior Backend Engineer", "Product Designer"].map((t, i) => (
                  <div key={t} className="flex items-center justify-between rounded-lg px-3 py-2.5 ring-1 ring-stone-200">
                    <div>
                      <p className="text-sm font-medium transition-colors duration-300" style={{ color: i === 0 ? accentHex(accent) : undefined }}>
                        {t}
                      </p>
                      <p className="text-xs text-stone-500">Engineering · Remote{showSalary ? " · $150k–$185k" : ""}</p>
                    </div>
                    <span className="text-stone-300">→</span>
                  </div>
                ))}
              </div>
              <span
                className="mt-4 inline-flex rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-colors duration-300"
                style={{ backgroundColor: accentHex(accent) }}
              >
                Apply now
              </span>
            </div>
          </div>
        </div>
      </aside>
    </form>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-stone-800" id={id}>
          {label}
        </p>
        {hint && <p className="mt-0.5 text-sm text-stone-500">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
          checked ? "bg-brand-600" : "bg-stone-300",
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200",
            checked ? "translate-x-5" : "translate-x-0",
          )}
        />
      </button>
    </div>
  );
}
