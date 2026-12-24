"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { useForm, useWatch, type FieldErrors, type FieldPath, type Resolver } from "react-hook-form";
import { track } from "@/lib/analytics";
import { cx } from "@/components/marketing/ui";
import { createClient } from "@/lib/supabase/client";
import type { JobQuestion, StandardField } from "@/lib/jobs/form-schema";
import { validateAnswers } from "@/lib/apply/answers";
import {
  DEMOGRAPHIC_QUESTIONS,
  NO_DEMOGRAPHICS,
  validateDemographics,
  type DemographicsConfig,
} from "@/lib/jobs/demographics";
import { readSource } from "@/lib/apply/source";
import { clearDraft, loadDraft, saveDraft, type DraftValues } from "@/lib/apply/draft";
import { legal } from "@/lib/marketing/legal";
import { turnstileHeaders, useTurnstile } from "@/components/security/turnstile";
import {
  MAX_RESUME_BYTES,
  resumeMimeType,
  submitRequest,
  type Prefill,
  type SubmitRequest,
  type UploadUrlResponse,
} from "@/lib/apply/contracts";

type ResumeState =
  | { status: "idle" }
  | { status: "uploading" | "reading"; fileName: string }
  | { status: "ready"; fileName: string; filled: number }
  | { status: "manual"; fileName: string; message: string }
  | { status: "error"; message: string };

/**
 * Answers live under "q_<id>" rather than the bare id: react-hook-form reads a
 * numeric path segment as an array index, and question ids may be all digits.
 */
type Values = {
  fields: Record<StandardField, string>;
  answers: Record<string, string>;
  /** Voluntary self-identification. Never saved in the draft. */
  demographics: Record<string, string>;
};

type FieldDef = { key: StandardField; label: string; type?: string; required?: boolean; autoComplete?: string; placeholder?: string };

const FIELD_DEFS: FieldDef[] = [
  { key: "full_name", label: "Full name", required: true, autoComplete: "name" },
  { key: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  { key: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { key: "location", label: "Location", autoComplete: "address-level2", placeholder: "City, country" },
  { key: "linkedin_url", label: "LinkedIn", type: "url", placeholder: "linkedin.com/in/…" },
  { key: "github_url", label: "GitHub", type: "url", placeholder: "github.com/…" },
  { key: "portfolio_url", label: "Portfolio or website", type: "url", autoComplete: "url" },
];

const TEXT_LIMITS = { short_text: 500, long_text: 5000 } as const;

const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const answerKey = (id: string) => `q_${id}`;

function emptyValues(questions: JobQuestion[], demographics: DemographicsConfig): Values {
  return {
    fields: Object.fromEntries(FIELD_DEFS.map((f) => [f.key, ""])) as Record<StandardField, string>,
    answers: Object.fromEntries(questions.map((q) => [answerKey(q.id), ""])),
    demographics: Object.fromEntries(demographics.fields.map((f) => [f, ""])),
  };
}

function toAnswerIds(answers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(answers).map(([k, v]) => [k.replace(/^q_/, ""), v]));
}

/** The same rules the server applies: the contract's field schema plus the job's questions. */
export function applyResolver(questions: JobQuestion[], demographics: DemographicsConfig = NO_DEMOGRAPHICS): Resolver<Values> {
  return async (values) => {
    const fieldErrors: Record<string, { type: string; message: string }> = {};
    const answerErrors: Record<string, { type: string; message: string }> = {};
    const demographicErrors: Record<string, { type: string; message: string }> = {};

    const parsed = submitRequest.shape.fields.safeParse(values.fields);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        fieldErrors[key] ??= { type: "validate", message: issue.message };
      }
    }

    const checked = validateAnswers(questions, toAnswerIds(values.answers));
    if (!checked.ok) {
      for (const [id, message] of Object.entries(checked.errors)) {
        answerErrors[answerKey(id)] = { type: "validate", message };
      }
    }

    const eeo = validateDemographics(demographics, values.demographics ?? {});
    if (!eeo.ok) {
      for (const [field, message] of Object.entries(eeo.errors)) demographicErrors[field] = { type: "validate", message };
    }

    const errors: Record<string, unknown> = {};
    if (Object.keys(fieldErrors).length) errors.fields = fieldErrors;
    if (Object.keys(answerErrors).length) errors.answers = answerErrors;
    if (Object.keys(demographicErrors).length) errors.demographics = demographicErrors;
    return Object.keys(errors).length
      ? { values: {}, errors: errors as FieldErrors<Values> }
      : { values, errors: {} };
  };
}

class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details?: { fields?: Record<string, string>; answers?: Record<string, string>; demographics?: Record<string, string> },
  ) {
    super(message);
  }
}

async function postJson<T>(url: string, body: unknown, headers: Record<string, string> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  } catch {
    throw new RequestError("We couldn't reach the server. Check your connection and try again.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new RequestError(data.error ?? "Something went wrong", res.status, data.details);
  return data as T;
}

type ApplyFormProps = {
  jobId: string;
  questions: JobQuestion[];
  demographics?: DemographicsConfig;
  orgName: string;
  jobTitle: string;
  careersHref: string;
  /** The job's reply promise, if it makes one. */
  replyWithinDays?: number | null;
};

const noSubscribe = () => () => {};

/**
 * The server render has no saved draft (localStorage is browser-only), so once the
 * page hydrates the form remounts and reads the draft into its initial values.
 */
export function ApplyForm(props: ApplyFormProps) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  return <ApplyFormInner key={hydrated ? "client" : "server"} canUseDraft={hydrated} {...props} />;
}

function withDraft(questions: JobQuestion[], demographics: DemographicsConfig, draft: DraftValues | null): Values {
  const values = emptyValues(questions, demographics);
  if (!draft) return values;
  for (const key of Object.keys(values.fields) as StandardField[]) values.fields[key] = draft.fields[key] ?? "";
  for (const key of Object.keys(values.answers)) values.answers[key] = draft.answers[key] ?? "";
  return values;
}

function ApplyFormInner({
  jobId,
  questions,
  demographics = NO_DEMOGRAPHICS,
  orgName,
  jobTitle,
  careersHref,
  replyWithinDays,
  canUseDraft,
}: ApplyFormProps & { canUseDraft: boolean }) {
  const [draft] = useState(() => (canUseDraft ? loadDraft(jobId) : null));
  const resolver = useMemo(() => applyResolver(questions, demographics), [questions, demographics]);
  const [defaults] = useState(() => withDraft(questions, demographics, draft));
  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    setError,
    setFocus,
    reset,
    control,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<Values>({ resolver, defaultValues: defaults });
  const values = useWatch({ control });

  const [resume, setResume] = useState<ResumeState>({ status: "idle" });
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [prefilled, setPrefilled] = useState<Set<string>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedAs, setSubmittedAs] = useState<string | null>(null);
  const [restored, setRestored] = useState(draft !== null);

  const started = useRef(false);
  function markStarted() {
    if (started.current) return;
    started.current = true;
    track("apply_start", { job_id: jobId });
  }

  const busy = resume.status === "uploading" || resume.status === "reading";
  // Bot check for starting an upload and for submitting. Invisible unless Cloudflare needs a click.
  const turnstile = useTurnstile("apply");

  // Keep the draft up to date as the candidate types.
  useEffect(() => {
    if (!canUseDraft || submittedAs) return;
    const timer = setTimeout(() => {
      saveDraft(jobId, {
        fields: { ...(values.fields as Record<string, string>) },
        answers: { ...(values.answers as Record<string, string>) },
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [canUseDraft, jobId, values, submittedAs]);

  function startOver() {
    clearDraft(jobId);
    reset(emptyValues(questions, demographics));
    setPrefilled(new Set());
    setRestored(false);
  }

  function unmark(key: string) {
    setPrefilled((current) => {
      if (!current.has(key)) return current;
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  }

  async function handleFile(file: File) {
    const mimeType = resumeMimeType(file);
    if (!mimeType) {
      setResume({ status: "error", message: "Upload a PDF or Word (.docx) file." });
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setResume({ status: "error", message: "That file is over 10 MB. Try a smaller PDF." });
      return;
    }

    try {
      setResume({ status: "uploading", fileName: file.name });
      const upload = await postJson<UploadUrlResponse>(
        "/api/apply/upload-url",
        { jobId, fileName: file.name, mimeType, size: file.size },
        turnstileHeaders(await turnstile.getToken()),
      );

      const { error } = await createClient()
        .storage.from("resumes")
        .uploadToSignedUrl(upload.path, upload.token, file, { contentType: mimeType });
      if (error) throw new Error("Upload failed. Please try again.");
      setResumeId(upload.resumeId);
      track("resume_upload", { job_id: jobId });

      setResume({ status: "reading", fileName: file.name });
      try {
        const prefill = await postJson<Prefill>("/api/apply/parse", { jobId, resumeId: upload.resumeId });
        const filled = applyPrefill(prefill);
        setResume({ status: "ready", fileName: file.name, filled });
      } catch (err) {
        // The resume is still attached; the candidate just fills the form by hand.
        setResume({
          status: "manual",
          fileName: file.name,
          message: err instanceof Error ? err.message : "We couldn't read that resume.",
        });
      }
    } catch (err) {
      setResumeId(null);
      setResume({ status: "error", message: err instanceof Error ? err.message : "Upload failed." });
    }
  }

  /** Fill only empty inputs, so we never overwrite something the candidate typed. */
  function applyPrefill(prefill: Prefill): number {
    const current = getValues();
    const filled = new Set<string>();

    for (const [key, value] of Object.entries(prefill.fields) as [StandardField, string][]) {
      if (key in current.fields && !current.fields[key]?.trim() && value?.trim()) {
        setValue(`fields.${key}`, value, { shouldDirty: true, shouldValidate: submitCount > 0 });
        filled.add(key);
      }
    }
    for (const [id, value] of Object.entries(prefill.answers)) {
      const key = answerKey(id);
      if (key in current.answers && !current.answers[key]?.trim() && value?.trim()) {
        setValue(`answers.${key}`, value, { shouldDirty: true, shouldValidate: submitCount > 0 });
        filled.add(`q:${id}`);
      }
    }

    setPrefilled((existing) => new Set([...existing, ...filled]));
    return filled.size;
  }

  function removeResume() {
    setResumeId(null);
    setResume({ status: "idle" });
  }

  async function onValid(data: Values) {
    setFormError(null);
    const payload: SubmitRequest = {
      jobId,
      resumeId,
      fields: data.fields,
      answers: toAnswerIds(data.answers),
      demographics: data.demographics ?? {},
      aiPrefilled: [...prefilled],
      source: readSource(careersHref.split("/").pop() ?? ""),
    };

    try {
      await postJson("/api/apply/submit", payload, turnstileHeaders(await turnstile.getToken()));
      clearDraft(jobId);
      track("application_submit", { job_id: jobId });
      setSubmittedAs(data.fields.email.trim());
    } catch (err) {
      const details = err instanceof RequestError ? err.details : undefined;
      const names: FieldPath<Values>[] = [];
      for (const [key, message] of Object.entries(details?.fields ?? {})) {
        const name = `fields.${key}` as FieldPath<Values>;
        setError(name, { type: "server", message });
        names.push(name);
      }
      for (const [id, message] of Object.entries(details?.answers ?? {})) {
        const name = `answers.${answerKey(id)}` as FieldPath<Values>;
        setError(name, { type: "server", message });
        names.push(name);
      }
      for (const [field, message] of Object.entries(details?.demographics ?? {})) {
        const name = `demographics.${field}` as FieldPath<Values>;
        setError(name, { type: "server", message });
        names.push(name);
      }
      if (err instanceof RequestError && err.status === 409 && /resume/i.test(err.message)) removeResume();
      setFormError(err instanceof Error ? err.message : "Something went wrong.");
      if (names[0]) setFocus(names[0]);
      else requestAnimationFrame(() => document.getElementById(`apply-summary-${jobId}`)?.focus());
    }
  }

  if (submittedAs) {
    return <ApplySuccess email={submittedAs} orgName={orgName} jobTitle={jobTitle} careersHref={careersHref} replyWithinDays={replyWithinDays} />;
  }

  const labels = new Map<string, string>([
    ...FIELD_DEFS.map((f) => [`fields.${f.key}`, f.label] as [string, string]),
    ...questions.map((q) => [`answers.${answerKey(q.id)}`, q.label] as [string, string]),
    ...demographics.fields.map((f) => [`demographics.${f}`, DEMOGRAPHIC_QUESTIONS[f].label] as [string, string]),
  ]);
  const errorList: [string, string][] = [];
  for (const [scope, group] of [
    ["fields", errors.fields],
    ["answers", errors.answers],
    ["demographics", errors.demographics],
  ] as const) {
    for (const [key, error] of Object.entries(group ?? {}) as [string, { message?: unknown } | undefined][]) {
      if (typeof error?.message === "string") errorList.push([`${scope}.${key}`, error.message]);
    }
  }
  const showSummary = submitCount > 0 && (errorList.length > 0 || formError);

  return (
    <form onSubmit={handleSubmit(onValid)} onFocus={markStarted} className="mt-6 space-y-8" noValidate>
      {restored && (
        <div className="flex animate-fade-in flex-wrap items-center justify-between gap-3 rounded-lg bg-stone-100 px-4 py-3 text-sm text-stone-700">
          <span>We restored the answers you started earlier on this device.</span>
          <button type="button" onClick={startOver} className="font-medium text-stone-900 underline-offset-2 hover:underline">
            Start over
          </button>
        </div>
      )}

      <ResumeDropzone
        state={resume}
        busy={busy}
        onFile={(file) => void handleFile(file)}
        onRemove={removeResume}
      />

      <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-sm font-semibold text-stone-900">Your details</legend>
        {FIELD_DEFS.map((f) => {
          const error = errors.fields?.[f.key]?.message;
          return (
            <Field key={f.key} id={f.key} label={f.label} required={f.required} aiFilled={prefilled.has(f.key)} error={error}>
              <input
                id={f.key}
                type={f.type ?? "text"}
                autoComplete={f.autoComplete}
                placeholder={f.placeholder}
                aria-required={f.required || undefined}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${f.key}-error` : undefined}
                {...register(`fields.${f.key}`, { onChange: () => unmark(f.key) })}
                className={inputClass(prefilled.has(f.key), Boolean(error))}
              />
            </Field>
          );
        })}
      </fieldset>

      {questions.length > 0 && (
        <fieldset disabled={busy} className="space-y-6">
          <legend className="mb-4 text-sm font-semibold text-stone-900">A few questions from {orgName}</legend>
          {questions.map((q) => {
            const key = answerKey(q.id);
            const marker = `q:${q.id}`;
            return (
              <QuestionInput
                key={q.id}
                question={q}
                aiFilled={prefilled.has(marker)}
                error={errors.answers?.[key]?.message}
                length={values.answers?.[key]?.length ?? 0}
                registration={register(`answers.${key}`, { onChange: () => unmark(marker) })}
              />
            );
          })}
        </fieldset>
      )}

      {demographics.fields.length > 0 && (
        <fieldset disabled={busy} className="space-y-6 rounded-xl bg-stone-50 p-5 ring-1 ring-stone-200">
          <legend className="float-left w-full text-sm font-semibold text-stone-900">Voluntary self-identification</legend>
          <div className="clear-both">
            <p className="text-sm text-stone-600">
              {orgName} is an equal opportunity employer and asks these questions to understand who applies. Answering is voluntary and
              won&apos;t affect your application. Your answers are kept separately and aren&apos;t shown to the people reviewing it.
              {demographics.require_response && " Please choose an option for each, including “I don't wish to answer”."}
            </p>
          </div>
          {demographics.fields.map((field) => {
            const question = DEMOGRAPHIC_QUESTIONS[field];
            const id = `eeo_${field}`;
            const error = errors.demographics?.[field]?.message;
            return (
              <fieldset key={field} aria-describedby={error ? `${id}-error` : undefined}>
                <legend className="flex items-center gap-2 text-sm font-medium text-stone-800">
                  {question.label}
                  {demographics.require_response && (
                    <span className="text-stone-400" aria-hidden="true">
                      *
                    </span>
                  )}
                </legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {question.options.map((option, i) => (
                    <label
                      key={option.value}
                      className="flex items-start gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 transition has-checked:border-(--accent,#1c1917) has-checked:ring-1 has-checked:ring-(--accent,#1c1917)"
                    >
                      <input
                        id={i === 0 ? id : undefined}
                        type="radio"
                        value={option.value}
                        {...register(`demographics.${field}`)}
                        className="mt-0.5 accent-(--accent,#1c1917)"
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
                {error && (
                  <p id={`${id}-error`} className="mt-1.5 animate-fade-in text-sm text-red-700">
                    {error}
                  </p>
                )}
              </fieldset>
            );
          })}
        </fieldset>
      )}

      {showSummary && (
        <div
          id={`apply-summary-${jobId}`}
          tabIndex={-1}
          role="alert"
          className="animate-shake rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 outline-none ring-1 ring-red-200"
        >
          <p className="font-medium">{formError ?? "Please fix the following before you submit:"}</p>
          {errorList.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {errorList.map(([name, message]) => (
                <li key={name}>
                  <button
                    type="button"
                    onClick={() => setFocus(name as FieldPath<Values>)}
                    className="text-left underline underline-offset-2 hover:text-red-950"
                  >
                    {labels.get(name) ?? "Field"}: {message}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div>
        {turnstile.widget}
        <button
          type="submit"
          disabled={busy || isSubmitting}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-(--accent,#1c1917) px-4 font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {isSubmitting && <Spinner />}
          {isSubmitting ? "Sending your application…" : busy ? "Reading your resume…" : "Submit application"}
        </button>
        <p className="mt-3 text-center text-xs text-stone-500">
          Your application goes only to the hiring team at {orgName}.
          {legal.published && (
            <>
              {" "}
              Wexley handles it for them, as our{" "}
              <a href="/privacy" target="_blank" className="underline underline-offset-2 hover:text-stone-900">
                privacy policy
              </a>{" "}
              explains.
            </>
          )}
        </p>
      </div>
    </form>
  );
}

function ResumeDropzone({
  state,
  busy,
  onFile,
  onRemove,
}: {
  state: ResumeState;
  busy: boolean;
  onFile: (file: File) => void;
  onRemove: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const attached = state.status === "uploading" || state.status === "reading" || state.status === "ready" || state.status === "manual";

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        if (!busy) setDragging(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && !busy) onFile(file);
      }}
      className={cx(
        "relative overflow-hidden rounded-xl border-2 border-dashed transition",
        dragging ? "border-(--accent) bg-stone-100" : "border-stone-300 bg-stone-50",
      )}
    >
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        id="resume"
        aria-label="Resume file"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />

      {attached ? (
        <div className="flex items-center gap-4 p-5">
          <FileIcon />
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="truncate text-sm font-medium text-stone-900">{state.fileName}</p>
            <ResumeStatus state={state} />
          </div>
          {!busy && (
            <div className="flex shrink-0 gap-3 text-sm font-medium">
              <button type="button" onClick={() => input.current?.click()} className="text-stone-700 hover:text-stone-950">
                Replace
              </button>
              <button type="button" onClick={onRemove} className="text-stone-500 hover:text-red-700">
                Remove
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex w-full flex-col items-center px-6 py-8 text-center outline-none focus-visible:bg-stone-100"
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-white text-(--accent,#1c1917) shadow-sm ring-1 ring-stone-200">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
              <path d="M12 16V4m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="mt-3 font-medium text-stone-900">
            {dragging ? "Drop it here" : "Upload your resume"}
          </span>
          <span className="mt-1 max-w-sm text-sm text-stone-600">
            Drag a file here or click to choose one. We&apos;ll fill in the form from it, and you can check everything
            before you send.
          </span>
          <span className="mt-2 text-xs text-stone-500">PDF or Word (.docx), up to 10 MB</span>
          {state.status === "error" && (
            <span role="alert" className="mt-3 text-sm font-medium text-red-700">
              {state.message}
            </span>
          )}
        </button>
      )}

      {busy && (
        <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-stone-200" aria-hidden="true">
          <div className="h-full w-2/5 animate-indeterminate bg-(--accent,#1c1917)" />
        </div>
      )}
    </div>
  );
}

function ResumeStatus({ state }: { state: ResumeState }) {
  switch (state.status) {
    case "uploading":
      return <p className="text-sm text-stone-600">Uploading…</p>;
    case "reading":
      return <p className="text-sm text-stone-600">Reading your resume and filling in the form…</p>;
    case "ready":
      return (
        <p className="text-sm text-stone-600">
          {state.filled > 0
            ? `Filled in ${state.filled} ${state.filled === 1 ? "field" : "fields"}. Please check them below.`
            : "Attached. We couldn't find anything new to fill in."}
        </p>
      );
    case "manual":
      return <p className="text-sm text-stone-600">Attached. {state.message}</p>;
    default:
      return null;
  }
}

function FileIcon() {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-stone-500 ring-1 ring-stone-200">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" strokeLinejoin="round" />
        <path d="M14 3v5h5M9 13h6M9 17h4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function Spinner() {
  return <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />;
}

function inputClass(aiFilled: boolean, invalid: boolean) {
  return cx(
    "mt-1.5 w-full rounded-lg border px-3 py-2.5 text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-stone-400 focus:ring-2 focus:ring-(--accent,#1c1917)/20",
    invalid ? "border-red-400 bg-white" : aiFilled ? "border-amber-300 bg-amber-50/60" : "border-stone-300 bg-white",
  );
}

function Field({
  id,
  label,
  required,
  aiFilled,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  aiFilled: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium text-stone-800">
          {label}
          {required && (
            <span className="text-stone-400" aria-hidden="true">
              *
            </span>
          )}
          {aiFilled && (
            <span className="animate-fade-in rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              From your resume
            </span>
          )}
        </label>
        {hint}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 animate-fade-in text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

type Registration = ReturnType<ReturnType<typeof useForm<Values>>["register"]>;

function QuestionInput({
  question: q,
  aiFilled,
  error,
  length,
  registration,
}: {
  question: JobQuestion;
  aiFilled: boolean;
  error?: string;
  length: number;
  registration: Registration;
}) {
  const id = `q_${q.id}`;
  const a11y = {
    "aria-required": q.required || undefined,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  } as const;
  const className = inputClass(aiFilled, Boolean(error));

  if (q.type === "yes_no") {
    return (
      <fieldset aria-describedby={error ? `${id}-error` : undefined}>
        <legend className="flex items-center gap-2 text-sm font-medium text-stone-800">
          {q.label}
          {q.required && (
            <span className="text-stone-400" aria-hidden="true">
              *
            </span>
          )}
          {aiFilled && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
              From your resume
            </span>
          )}
        </legend>
        <div className="mt-2 flex gap-3">
          {(["yes", "no"] as const).map((option) => (
            <label
              key={option}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm text-stone-800 transition has-checked:border-(--accent,#1c1917) has-checked:ring-1 has-checked:ring-(--accent,#1c1917)"
            >
              <input type="radio" value={option} {...registration} className="accent-(--accent,#1c1917)" />
              {option === "yes" ? "Yes" : "No"}
            </label>
          ))}
        </div>
        {error && (
          <p id={`${id}-error`} className="mt-1.5 animate-fade-in text-sm text-red-700">
            {error}
          </p>
        )}
      </fieldset>
    );
  }

  let control: ReactNode;
  let hint: ReactNode = null;
  switch (q.type) {
    case "long_text": {
      const max = TEXT_LIMITS.long_text;
      control = <textarea id={id} rows={5} maxLength={max} {...a11y} {...registration} className={className} />;
      hint = (
        <span className={cx("text-xs tabular-nums", length > max * 0.9 ? "text-amber-700" : "text-stone-400")}>
          {length.toLocaleString()} / {max.toLocaleString()}
        </span>
      );
      break;
    }
    case "single_select":
      control = (
        <select id={id} {...a11y} {...registration} className={className}>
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
      control = <input id={id} type="text" inputMode="decimal" {...a11y} {...registration} className={className} />;
      break;
    default:
      control = (
        <input id={id} type="text" maxLength={TEXT_LIMITS.short_text} {...a11y} {...registration} className={className} />
      );
  }

  return (
    <Field id={id} label={q.label} required={q.required} aiFilled={aiFilled} error={error} hint={hint}>
      {control}
    </Field>
  );
}

function ApplySuccess({
  email,
  orgName,
  jobTitle,
  careersHref,
  replyWithinDays,
}: {
  email: string;
  orgName: string;
  jobTitle: string;
  careersHref: string;
  replyWithinDays?: number | null;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const steps = [
    { title: "The team reviews it", body: `The hiring team at ${orgName} will read your application.` },
    { title: replyWithinDays ? `You'll hear back within ${replyWithinDays} days` : "You'll hear back by email", body: `Any updates go to ${email}, so keep an eye on your inbox.` },
    { title: "Next steps", body: "If it's a fit, they'll reach out to set up a conversation." },
  ];

  return (
    <div className="mt-6 animate-scale-in text-center">
      <svg viewBox="0 0 52 52" className="mx-auto size-16 text-(--accent,#1c1917)" aria-hidden="true">
        <circle cx="26" cy="26" r="24" fill="currentColor" opacity="0.1" />
        <path
          d="M15 27l7 7 15-16"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          className="animate-draw [stroke-dasharray:1]"
        />
      </svg>
      <h3 ref={heading} tabIndex={-1} className="mt-4 text-xl font-semibold tracking-tight text-stone-950 outline-none">
        Application sent
      </h3>
      <p className="mt-1 text-stone-600">
        Thanks for applying for {jobTitle} at {orgName}.
      </p>

      <ol className="stagger mx-auto mt-8 max-w-md space-y-4 text-left">
        {steps.map((step, i) => (
          <li key={step.title} className="flex animate-fade-up gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-stone-100 text-sm font-semibold text-stone-700">
              {i + 1}
            </span>
            <span>
              <span className="block text-sm font-medium text-stone-900">{step.title}</span>
              <span className="block text-sm text-stone-600">{step.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link
          href="/candidate"
          className="inline-flex h-10 items-center rounded-lg bg-(--accent,#1c1917) px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
        >
          Track your application
        </Link>
        <Link
          href={careersHref}
          className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-stone-800 ring-1 ring-stone-300 transition hover:bg-stone-50"
        >
          See other roles at {orgName}
        </Link>
      </div>
    </div>
  );
}
