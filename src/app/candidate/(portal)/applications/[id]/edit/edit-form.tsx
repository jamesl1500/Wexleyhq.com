"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { cx } from "@/components/marketing/ui";
import { validateAnswers } from "@/lib/apply/answers";
import { editApplicationRequest } from "@/lib/apply/contracts";
import type { JobQuestion } from "@/lib/jobs/form-schema";
import { STANDARD_FIELD_LABELS } from "@/lib/portal/labels";
import { updateApplication } from "../../../../actions";

export const EDITABLE_FIELDS = ["full_name", "phone", "location", "linkedin_url", "github_url", "portfolio_url"] as const;
export type EditableField = (typeof EDITABLE_FIELDS)[number];

export type EditValues = {
  fields: Record<EditableField, string>;
  answers: Record<string, string>;
};

type Errors = { fields: Partial<Record<EditableField, string>>; answers: Record<string, string> };

const NO_ERRORS: Errors = { fields: {}, answers: {} };

const FIELD_INPUT: Record<EditableField, { type?: string; autoComplete?: string; placeholder?: string; required?: boolean }> = {
  full_name: { autoComplete: "name", required: true },
  phone: { type: "tel", autoComplete: "tel" },
  location: { autoComplete: "address-level2", placeholder: "City, country" },
  linkedin_url: { type: "url", placeholder: "linkedin.com/in/…" },
  github_url: { type: "url", placeholder: "github.com/…" },
  portfolio_url: { type: "url", autoComplete: "url" },
};

const TEXT_LIMITS = { short_text: 500, long_text: 5000 } as const;

const fieldId = (key: string) => `edit-${key}`;
const answerId = (id: string) => `edit-q-${id}`;

/** The same checks the server runs: the apply contract's field rules and the job's questions. */
export function checkEdit(questions: JobQuestion[], values: EditValues): Errors {
  const errors: Errors = { fields: {}, answers: {} };
  const parsed = editApplicationRequest.shape.fields.safeParse(values.fields);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as EditableField;
      errors.fields[key] ??= issue.message;
    }
  }
  const checked = validateAnswers(questions, values.answers);
  if (!checked.ok) errors.answers = checked.errors;
  return errors;
}

const hasErrors = (e: Errors) => Object.keys(e.fields).length > 0 || Object.keys(e.answers).length > 0;

const sameValues = (a: EditValues, b: EditValues) =>
  EDITABLE_FIELDS.every((k) => a.fields[k].trim() === b.fields[k].trim()) &&
  Object.keys({ ...a.answers, ...b.answers }).every((k) => (a.answers[k] ?? "").trim() === (b.answers[k] ?? "").trim());

export function EditApplicationForm({
  applicationId,
  orgName,
  email,
  resumeFileName,
  questions,
  initial,
  cancelHref,
}: {
  applicationId: string;
  orgName: string;
  email: string;
  resumeFileName: string | null;
  questions: JobQuestion[];
  initial: EditValues;
  cancelHref: string;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>(NO_ERRORS);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = !sameValues(values, initial);

  // Leaving with unsaved changes asks first. Saving navigates away on purpose.
  useEffect(() => {
    if (!dirty || pending) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, pending]);

  function setField(key: EditableField, value: string) {
    setValues((v) => ({ ...v, fields: { ...v.fields, [key]: value } }));
    if (errors.fields[key]) setErrors((e) => ({ ...e, fields: { ...e.fields, [key]: undefined } }));
  }

  function setAnswer(id: string, value: string) {
    setValues((v) => ({ ...v, answers: { ...v.answers, [id]: value } }));
    if (errors.answers[id]) setErrors((e) => ({ ...e, answers: Object.fromEntries(Object.entries(e.answers).filter(([k]) => k !== id)) }));
  }

  function focusFirst(e: Errors) {
    const firstField = EDITABLE_FIELDS.find((k) => e.fields[k]);
    const firstAnswer = questions.find((q) => e.answers[q.id]);
    const id = firstField ? fieldId(firstField) : firstAnswer ? answerId(firstAnswer.id) : null;
    if (id) document.getElementById(id)?.focus();
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const local = checkEdit(questions, values);
    setErrors(local);
    if (hasErrors(local)) {
      focusFirst(local);
      return;
    }
    startTransition(async () => {
      const res = await updateApplication({ applicationId, fields: values.fields, answers: values.answers });
      // Success redirects back to the application, so anything returned is a problem.
      if (!res) return;
      const next: Errors = {
        fields: (res.fieldErrors ?? {}) as Errors["fields"],
        answers: res.answerErrors ?? {},
      };
      setErrors(next);
      setFormError(res.error ?? (hasErrors(next) ? "Some details need attention." : null));
      focusFirst(next);
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-8 space-y-8">
      <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
        <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-1 text-sm font-semibold text-stone-900">Your details</legend>
          <p className="text-sm text-stone-600 sm:col-span-2">
            These are shared with every application you&apos;ve sent to {orgName}.
          </p>
          {EDITABLE_FIELDS.map((key) => {
            const input = FIELD_INPUT[key];
            const error = errors.fields[key];
            return (
              <Field key={key} id={fieldId(key)} label={STANDARD_FIELD_LABELS[key]} required={input.required} error={error}>
                <input
                  id={fieldId(key)}
                  type={input.type ?? "text"}
                  autoComplete={input.autoComplete}
                  placeholder={input.placeholder}
                  value={values.fields[key]}
                  onChange={(e) => setField(key, e.target.value)}
                  aria-required={input.required || undefined}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${fieldId(key)}-error` : undefined}
                  className={inputClass(Boolean(error))}
                />
              </Field>
            );
          })}
          <div className="sm:col-span-2">
            <p className="text-sm font-medium text-stone-800">{STANDARD_FIELD_LABELS.email}</p>
            <p className="mt-1.5 rounded-lg bg-stone-50 px-3 py-2.5 text-stone-700 ring-1 ring-stone-200">{email}</p>
            <p className="mt-1.5 text-xs text-stone-500">
              This is the email you sign in with, so it can&apos;t be changed here.
            </p>
          </div>
        </fieldset>
      </section>

      {questions.length > 0 && (
        <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
          <fieldset disabled={pending} className="space-y-6">
            <legend className="mb-1 text-sm font-semibold text-stone-900">Questions from {orgName}</legend>
            {questions.map((q) => (
              <QuestionInput
                key={q.id}
                question={q}
                value={values.answers[q.id] ?? ""}
                error={errors.answers[q.id]}
                onChange={(value) => setAnswer(q.id, value)}
              />
            ))}
          </fieldset>
        </section>
      )}

      <p className="text-sm text-stone-600">
        {resumeFileName ? (
          <>
            Your resume (<span className="font-medium text-stone-800">{resumeFileName}</span>) can&apos;t be swapped here.
            To send a new one, reply to an email from {orgName}.
          </>
        ) : (
          <>To send a resume, reply to an email from {orgName}.</>
        )}
      </p>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
          {formError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-stone-200 pt-6">
        <button
          type="submit"
          disabled={pending || !dirty}
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-(--accent) px-5 font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
        >
          {pending && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
          {pending ? "Saving…" : "Save changes"}
        </button>
        <Link href={cancelHref} className="px-2 text-sm font-medium text-stone-600 hover:text-stone-900">
          Cancel
        </Link>
        <p className="w-full text-xs text-stone-500 sm:ml-auto sm:w-auto">The hiring team at {orgName} will see your changes.</p>
      </div>
    </form>
  );
}

function inputClass(invalid: boolean) {
  return cx(
    "mt-1.5 w-full rounded-lg border bg-white px-3 py-2.5 text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-stone-400 focus:ring-2 focus:ring-(--accent)/20",
    invalid ? "border-red-400" : "border-stone-300",
  );
}

function Field({
  id,
  label,
  required,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-stone-800">
          {label}
          {required && (
            <span className="ml-1 text-stone-400" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {hint}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function QuestionInput({
  question: q,
  value,
  error,
  onChange,
}: {
  question: JobQuestion;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = answerId(q.id);
  const a11y = {
    "aria-required": q.required || undefined,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  } as const;

  if (q.type === "yes_no") {
    return (
      <fieldset aria-describedby={error ? `${id}-error` : undefined}>
        <legend className="text-sm font-medium text-stone-800">
          {q.label}
          {q.required && (
            <span className="ml-1 text-stone-400" aria-hidden="true">
              *
            </span>
          )}
        </legend>
        <div className="mt-2 flex gap-3">
          {(["yes", "no"] as const).map((option, i) => (
            <label
              key={option}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm text-stone-800 transition has-checked:border-(--accent) has-checked:ring-1 has-checked:ring-(--accent)"
            >
              <input
                id={i === 0 ? id : undefined}
                type="radio"
                name={id}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                className="accent-(--accent)"
              />
              {option === "yes" ? "Yes" : "No"}
            </label>
          ))}
        </div>
        {error && (
          <p id={`${id}-error`} className="mt-1.5 text-sm text-red-700">
            {error}
          </p>
        )}
      </fieldset>
    );
  }

  const className = inputClass(Boolean(error));
  let control: ReactNode;
  let hint: ReactNode = null;
  switch (q.type) {
    case "long_text": {
      const max = TEXT_LIMITS.long_text;
      control = (
        <textarea id={id} rows={5} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} {...a11y} className={className} />
      );
      hint = (
        <span className={cx("text-xs tabular-nums", value.length > max * 0.9 ? "text-amber-700" : "text-stone-400")}>
          {value.length.toLocaleString()} / {max.toLocaleString()}
        </span>
      );
      break;
    }
    case "single_select":
      control = (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} {...a11y} className={className}>
          <option value="">Select…</option>
          {(q.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
      break;
    case "number":
      control = (
        <input id={id} type="text" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} {...a11y} className={className} />
      );
      break;
    default:
      control = (
        <input
          id={id}
          type="text"
          maxLength={TEXT_LIMITS.short_text}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...a11y}
          className={className}
        />
      );
  }

  return (
    <Field id={id} label={q.label} required={q.required} error={error} hint={hint}>
      {control}
    </Field>
  );
}
