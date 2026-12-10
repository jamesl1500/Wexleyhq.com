"use client";

import { useRef, useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import type { JobQuestion, StandardField } from "@/lib/jobs/form-schema";
import {
  MAX_RESUME_BYTES,
  RESUME_MIME_TYPES,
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

const FIELD_DEFS: { key: StandardField; label: string; type?: string; required?: boolean; autoComplete?: string }[] = [
  { key: "full_name", label: "Full name", required: true, autoComplete: "name" },
  { key: "email", label: "Email", type: "email", required: true, autoComplete: "email" },
  { key: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { key: "location", label: "Location", autoComplete: "address-level2" },
  { key: "linkedin_url", label: "LinkedIn", type: "url" },
  { key: "github_url", label: "GitHub", type: "url" },
  { key: "portfolio_url", label: "Portfolio or website", type: "url", autoComplete: "url" },
];

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error ?? "Something went wrong") as Error & { details?: unknown };
    err.details = data.details;
    throw err;
  }
  return data as T;
}

export function ApplyForm({ jobId, questions }: { jobId: string; questions: JobQuestion[] }) {
  const [resume, setResume] = useState<ResumeState>({ status: "idle" });
  const [resumeId, setResumeId] = useState<string | null>(null);
  const [fields, setFields] = useState<Partial<Record<StandardField, string>>>({});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [prefilled, setPrefilled] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const busy = resume.status === "uploading" || resume.status === "reading";

  async function handleFile(file: File) {
    if (!(RESUME_MIME_TYPES as readonly string[]).includes(file.type)) {
      setResume({ status: "error", message: "Upload a PDF or Word (.docx) file." });
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setResume({ status: "error", message: "That file is over 10 MB." });
      return;
    }

    try {
      setResume({ status: "uploading", fileName: file.name });
      const upload = await postJson<UploadUrlResponse>("/api/apply/upload-url", {
        jobId,
        fileName: file.name,
        mimeType: file.type,
        size: file.size,
      });

      const { error } = await createClient()
        .storage.from("resumes")
        .uploadToSignedUrl(upload.path, upload.token, file, { contentType: file.type });
      if (error) throw new Error("Upload failed. Please try again.");
      setResumeId(upload.resumeId);

      setResume({ status: "reading", fileName: file.name });
      try {
        const prefill = await postJson<Prefill>("/api/apply/parse", { jobId, resumeId: upload.resumeId });
        applyPrefill(prefill);
        setResume({ status: "ready", fileName: file.name, filled: prefill.prefilled.length });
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
  function applyPrefill(prefill: Prefill) {
    const filled = new Set<string>();

    setFields((current) => {
      const next = { ...current };
      for (const [key, value] of Object.entries(prefill.fields) as [StandardField, string][]) {
        if (!next[key]?.trim()) {
          next[key] = value;
          filled.add(key);
        }
      }
      return next;
    });

    setAnswers((current) => {
      const next = { ...current };
      for (const [id, value] of Object.entries(prefill.answers)) {
        if (!next[id]?.trim()) {
          next[id] = value;
          filled.add(`q:${id}`);
        }
      }
      return next;
    });

    setPrefilled(filled);
  }

  function markEdited(key: string) {
    if (!prefilled.has(key)) return;
    setPrefilled((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setFormError(null);

    const payload: SubmitRequest = {
      jobId,
      resumeId,
      fields: {
        full_name: fields.full_name ?? "",
        email: fields.email ?? "",
        phone: fields.phone,
        location: fields.location,
        linkedin_url: fields.linkedin_url,
        github_url: fields.github_url,
        portfolio_url: fields.portfolio_url,
      },
      answers,
      aiPrefilled: [...prefilled],
    };

    try {
      await postJson("/api/apply/submit", payload);
      setSubmitted(true);
    } catch (err) {
      const details = (err as { details?: { fieldErrors?: { fields?: string[] }; answers?: Record<string, string> } })
        .details;
      if (details?.answers) {
        setErrors(Object.fromEntries(Object.entries(details.answers).map(([k, v]) => [`q:${k}`, v])));
      }
      setFormError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="mt-6 rounded-xl bg-emerald-50 p-5 text-emerald-900">
        <p className="font-medium">Application sent.</p>
        <p className="mt-1 text-sm">Thanks for applying. The team will be in touch by email.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-8" noValidate>
      {/* Resume upload + autofill */}
      <div
        className="rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 p-6 text-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files?.[0];
          if (file && !busy) void handleFile(file);
        }}
      >
        <input
          ref={fileInput}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          id="resume"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />
        <ResumeStatus state={resume} />
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
          className="mt-4 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
        >
          {resume.status === "idle" || resume.status === "error" ? "Upload resume" : "Replace resume"}
        </button>
        <p className="mt-2 text-xs text-stone-500">PDF or Word, up to 10 MB</p>
      </div>

      <fieldset disabled={busy} className="grid gap-5 sm:grid-cols-2">
        <legend className="sr-only">Your details</legend>
        {FIELD_DEFS.map((f) => (
          <Field
            key={f.key}
            id={f.key}
            label={f.label}
            required={f.required}
            aiFilled={prefilled.has(f.key)}
            error={errors[f.key]}
          >
            <input
              id={f.key}
              name={f.key}
              type={f.type ?? "text"}
              autoComplete={f.autoComplete}
              required={f.required}
              value={fields[f.key] ?? ""}
              onChange={(e) => {
                setFields((cur) => ({ ...cur, [f.key]: e.target.value }));
                markEdited(f.key);
              }}
              className={inputClass(prefilled.has(f.key))}
            />
          </Field>
        ))}
      </fieldset>

      {questions.length > 0 && (
        <fieldset disabled={busy} className="space-y-5">
          <legend className="text-sm font-semibold text-stone-900">A few questions</legend>
          {questions.map((q) => (
            <QuestionInput
              key={q.id}
              question={q}
              value={answers[q.id] ?? ""}
              aiFilled={prefilled.has(`q:${q.id}`)}
              error={errors[`q:${q.id}`]}
              onChange={(value) => {
                setAnswers((cur) => ({ ...cur, [q.id]: value }));
                markEdited(`q:${q.id}`);
              }}
            />
          ))}
        </fieldset>
      )}

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {formError}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || submitting}
        className="w-full rounded-lg bg-stone-900 px-4 py-3 font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
      >
        {submitting ? "Sending…" : "Submit application"}
      </button>
    </form>
  );
}

function ResumeStatus({ state }: { state: ResumeState }) {
  switch (state.status) {
    case "idle":
      return (
        <>
          <p className="font-medium text-stone-900">Start with your resume</p>
          <p className="mt-1 text-sm text-stone-600">
            We&apos;ll fill in the form from it. You can check and change everything before you submit.
          </p>
        </>
      );
    case "uploading":
      return <p className="text-sm text-stone-700">Uploading {state.fileName}…</p>;
    case "reading":
      return <p className="text-sm text-stone-700">Reading your resume…</p>;
    case "ready":
      return (
        <p className="text-sm text-stone-700">
          <span className="font-medium text-stone-900">{state.fileName}</span> attached.{" "}
          {state.filled > 0
            ? `We filled in ${state.filled} ${state.filled === 1 ? "field" : "fields"} — please check them.`
            : "We couldn't find details to fill in, so please complete the form."}
        </p>
      );
    case "manual":
      return (
        <p className="text-sm text-stone-700">
          <span className="font-medium text-stone-900">{state.fileName}</span> attached. {state.message}
        </p>
      );
    case "error":
      return (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      );
  }
}

function inputClass(aiFilled: boolean) {
  return `mt-1 w-full rounded-lg border px-3 py-2 text-stone-900 outline-none transition focus:ring-2 focus:ring-stone-900/20 ${
    aiFilled ? "border-amber-300 bg-amber-50/60" : "border-stone-300 bg-white"
  }`;
}

function Field({
  id,
  label,
  required,
  aiFilled,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  aiFilled: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium text-stone-800">
        {label}
        {required && <span className="text-stone-400">*</span>}
        {aiFilled && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            From your resume
          </span>
        )}
      </label>
      {children}
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

function QuestionInput({
  question: q,
  value,
  aiFilled,
  error,
  onChange,
}: {
  question: JobQuestion;
  value: string;
  aiFilled: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const id = `q_${q.id}`;
  let control: React.ReactNode;

  switch (q.type) {
    case "long_text":
      control = (
        <textarea id={id} rows={4} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass(aiFilled)} />
      );
      break;
    case "yes_no":
    case "single_select": {
      const options = q.type === "yes_no" ? ["yes", "no"] : (q.options ?? []);
      control = (
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass(aiFilled)}>
          <option value="">Select…</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {q.type === "yes_no" ? (o === "yes" ? "Yes" : "No") : o}
            </option>
          ))}
        </select>
      );
      break;
    }
    case "number":
      control = (
        <input id={id} type="number" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className={inputClass(aiFilled)} />
      );
      break;
    default:
      control = (
        <input id={id} type="text" value={value} onChange={(e) => onChange(e.target.value)} className={inputClass(aiFilled)} />
      );
  }

  return (
    <Field id={id} label={q.label} required={q.required} aiFilled={aiFilled} error={error}>
      {control}
    </Field>
  );
}
