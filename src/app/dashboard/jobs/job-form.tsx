"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useId, useState } from "react";
import { useFieldArray, useForm, useWatch, type FieldErrors as RhfErrors } from "react-hook-form";
import { Alert, Field, SubmitButton, inputClass } from "@/components/auth/form";
import { buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import {
  CURRENCIES,
  EMPLOYMENT_TYPES,
  QUESTION_TYPES,
  REMOTE_TYPES,
  jobSchema,
  type JobInput,
  type JobOutput,
} from "@/lib/dashboard/schemas";
import { UPGRADE_NOTE } from "@/lib/billing/plans";
import { REPLY_PROMISES } from "@/lib/replies";
import { applyServerErrors } from "@/lib/hooks/use-server-errors";
import { DEMOGRAPHIC_FIELDS, DEMOGRAPHIC_QUESTIONS } from "@/lib/jobs/demographics";
import type { JobActionResult } from "../actions/jobs";

export const blankQuestion: JobInput["questions"][number] = {
  id: "",
  label: "",
  type: "short_text",
  required: false,
  aiFillable: true,
  options: "",
};

type Question = JobInput["questions"][number];

/**
 * Common screening questions that are lawful to ask and often required in
 * practice. They're ordinary questions: visible to the team, editable, removable.
 * AI never answers them from a resume.
 */
export const LEGAL_PRESETS: { key: string; button: string; question: Question }[] = [
  {
    key: "work_authorization",
    button: "Work authorization",
    question: {
      ...blankQuestion,
      label: "Are you legally authorized to work in the country where this job is located?",
      type: "yes_no",
      required: true,
      aiFillable: false,
    },
  },
  {
    key: "sponsorship",
    button: "Visa sponsorship",
    question: {
      ...blankQuestion,
      label: "Will you now or in the future require sponsorship for employment visa status?",
      type: "yes_no",
      required: true,
      aiFillable: false,
    },
  },
  {
    key: "age",
    button: "18 or older",
    question: { ...blankQuestion, label: "Are you at least 18 years old?", type: "yes_no", required: true, aiFillable: false },
  },
];

export const emptyJob: JobInput = {
  title: "",
  department: "",
  location: "",
  remoteType: "",
  employmentType: "full_time",
  salaryMin: "",
  salaryMax: "",
  salaryCurrency: "USD",
  description: "",
  replyWithinDays: "",
  questions: [],
  demographics: { fields: [], requireResponse: false },
};

export function JobForm({
  action,
  defaultValues = emptyJob,
  submitLabel,
  cancelHref,
  questionAutofill = true,
}: {
  action: (input: JobInput) => Promise<JobActionResult>;
  defaultValues?: JobInput;
  submitLabel: string;
  cancelHref: string;
  /** False on Starter: custom questions are never sent to AI, so the toggle is hidden. */
  questionAutofill?: boolean;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<JobInput, unknown, JobOutput>({ resolver: zodResolver(jobSchema), defaultValues });
  const { fields, append, remove, move } = useFieldArray({ control, name: "questions" });
  const questionLabels = useWatch({ control, name: "questions" })?.map((q) => q.label.trim()) ?? [];
  const watchedDemographics: unknown = useWatch({ control, name: "demographics.fields" });
  const askedDemographics = Array.isArray(watchedDemographics) ? watchedDemographics : [];

  // Send the raw form values; the server parses them with the same schema.
  const onSubmit = handleSubmit(async () => {
    setFormError(null);
    const res = await action(getValues());
    if (!res || applyServerErrors(res.fieldErrors, setError)) return;
    if (res.error) setFormError(res.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-8">
      {formError && <Alert>{formError}</Alert>}

      <Section title="The role" description="Shown at the top of the posting and on your careers page.">
        <Field label="Job title" placeholder="Senior Backend Engineer" error={errors.title?.message} {...register("title")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Department" placeholder="Engineering" error={errors.department?.message} {...register("department")} />
          <Field label="Location" placeholder="Austin, TX" error={errors.location?.message} {...register("location")} />
          <Select label="Workplace" error={errors.remoteType?.message} {...register("remoteType")}>
            <option value="">Not specified</option>
            {REMOTE_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <Select label="Employment type" error={errors.employmentType?.message} {...register("employmentType")}>
            <option value="">Not specified</option>
            {EMPLOYMENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </div>
      </Section>

      <Section
        title="Compensation"
        description="Optional, but postings with a salary range get more and better-matched applicants. Required by law in some places."
      >
        <div className="grid gap-5 sm:grid-cols-[1fr_1fr_8rem]">
          <Field label="Minimum (yearly)" inputMode="numeric" placeholder="120000" error={errors.salaryMin?.message} {...register("salaryMin")} />
          <Field label="Maximum (yearly)" inputMode="numeric" placeholder="150000" error={errors.salaryMax?.message} {...register("salaryMax")} />
          <Select label="Currency" {...register("salaryCurrency")}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>
      </Section>

      <Section title="Description" description="Plain text. Line breaks are kept on the posting.">
        <TextArea
          label="Job description"
          rows={14}
          placeholder={"About the role\n\nWhat you'll do\n- …\n\nWhat we're looking for\n- …"}
          error={errors.description?.message}
          {...register("description")}
        />
      </Section>

      <Section
        title="Reply promise"
        description="Tell candidates when they'll hear back. It's shown on the posting and in their confirmation, and your team sees a countdown."
      >
        <div>
          <Select label="Candidates hear back" error={errors.replyWithinDays?.message} {...register("replyWithinDays")}>
            <option value="">No promise</option>
            {REPLY_PROMISES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Select>
          <p className="mt-1.5 text-sm text-stone-500">
            An interview invite, a rejection email or an update you send all count. Changing this only affects new applicants.
          </p>
        </div>
      </Section>

      <Section
        title="Application questions"
        description="Name, email, phone, location, links and resume are always asked. Add anything else you need to screen."
      >
        {fields.length === 0 && <p className="text-sm text-stone-500">No extra questions.</p>}
        <ol className="space-y-4">
          {fields.map((field, i) => (
            <QuestionEditor
              key={field.id}
              index={i}
              count={fields.length}
              control={control}
              register={register}
              errors={errors}
              questionAutofill={questionAutofill}
              onMove={(to) => move(i, to)}
              onRemove={() => remove(i)}
            />
          ))}
        </ol>
        {fields.length < 50 && (
          <button type="button" onClick={() => append({ ...blankQuestion })} className={buttonClass.secondary}>
            + Add question
          </button>
        )}
        <div className="border-t border-stone-100 pt-4">
          <p className="text-sm font-medium text-stone-800">Common legal questions</p>
          <p className="mt-0.5 text-sm text-stone-500">Added as required yes/no questions. Edit the wording to fit where you hire.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {LEGAL_PRESETS.map((preset) => {
              const added = questionLabels.includes(preset.question.label);
              return (
                <button
                  key={preset.key}
                  type="button"
                  disabled={added || fields.length >= 50}
                  onClick={() => append({ ...preset.question })}
                  className={cx(buttonClass.secondary, "disabled:opacity-60")}
                >
                  {added ? `✓ ${preset.button}` : `+ ${preset.button}`}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      <Section
        title="Voluntary self-identification"
        description="Equal opportunity (EEO) questions, shown in their own section of the application. Answers are stored apart from the application, never shown to reviewers, and reported to owners and admins only as totals."
      >
        <fieldset>
          <legend className="text-sm font-medium text-stone-800">Ask about</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {DEMOGRAPHIC_FIELDS.map((field) => (
              <label key={field} className="flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" value={field} className="size-4 accent-brand-600" {...register("demographics.fields")} />
                {DEMOGRAPHIC_QUESTIONS[field].label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className={cx("flex items-start gap-2 text-sm", askedDemographics.length ? "text-stone-700" : "text-stone-400")}>
          <input
            type="checkbox"
            disabled={askedDemographics.length === 0}
            className="mt-0.5 size-4 accent-brand-600"
            {...register("demographics.requireResponse")}
          />
          <span>
            Require a response
            <span className="block text-stone-500">
              Candidates must pick an option to submit. &ldquo;I don&apos;t wish to answer&rdquo; is always one of them: these answers
              can&apos;t be made compulsory.
            </span>
          </span>
        </label>
      </Section>

      <div className="flex flex-col-reverse gap-3 border-t border-stone-200 pt-6 sm:flex-row sm:justify-end">
        <Link href={cancelHref} className={cx(buttonClass.secondary, "h-11")}>
          Cancel
        </Link>
        <SubmitButton pending={isSubmitting} pendingLabel="Saving…" className="sm:w-auto">
          {submitLabel}
        </SubmitButton>
      </div>
    </form>
  );
}

function QuestionEditor({
  index: i,
  count,
  control,
  register,
  errors,
  questionAutofill,
  onMove,
  onRemove,
}: {
  questionAutofill: boolean;
  index: number;
  count: number;
  control: ReturnType<typeof useForm<JobInput, unknown, JobOutput>>["control"];
  register: ReturnType<typeof useForm<JobInput, unknown, JobOutput>>["register"];
  errors: RhfErrors<JobInput>;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const type = useWatch({ control, name: `questions.${i}.type` });
  const err = errors.questions?.[i];
  return (
    <li className="rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-stone-700">Question {i + 1}</p>
        <div className="flex items-center gap-1">
          <button type="button" className={buttonClass.ghost} onClick={() => onMove(i - 1)} disabled={i === 0} aria-label={`Move question ${i + 1} up`}>
            ↑
          </button>
          <button
            type="button"
            className={buttonClass.ghost}
            onClick={() => onMove(i + 1)}
            disabled={i === count - 1}
            aria-label={`Move question ${i + 1} down`}
          >
            ↓
          </button>
          <button type="button" className={cx(buttonClass.ghost, "text-rose-600")} onClick={onRemove} aria-label={`Remove question ${i + 1}`}>
            Remove
          </button>
        </div>
      </div>
      <input type="hidden" {...register(`questions.${i}.id`)} />
      <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_12rem]">
        <Field label="Question" error={err?.label?.message} {...register(`questions.${i}.label`)} />
        <Select label="Answer type" {...register(`questions.${i}.type`)}>
          {QUESTION_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </div>
      {type === "single_select" && (
        <div className="mt-4">
          <TextArea label="Options (one per line)" rows={4} error={err?.options?.message} {...register(`questions.${i}.options`)} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-700">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-brand-600" {...register(`questions.${i}.required`)} />
          Required
        </label>
        {questionAutofill ? (
          <label className="flex items-center gap-2" title="Let AI suggest an answer from the candidate's resume. They always review it.">
            <input type="checkbox" className="size-4 accent-brand-600" {...register(`questions.${i}.aiFillable`)} />
            AI can suggest an answer from the resume
          </label>
        ) : (
          <p className="text-stone-500">AI answers from the resume: {UPGRADE_NOTE}</p>
        )}
      </div>
    </li>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <div>
        <h2 className="font-semibold text-stone-950">{title}</h2>
        <p className="mt-1 text-sm text-stone-600">{description}</p>
      </div>
      <div className="space-y-5 rounded-xl bg-white p-5 ring-1 ring-stone-200">{children}</div>
    </section>
  );
}

function Select({ label, error, children, ...props }: React.ComponentProps<"select"> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-stone-800">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        className={cx(inputClass, "mt-1.5", error ? "border-rose-400" : "border-stone-300")}
        {...props}
      >
        {children}
      </select>
      {error && <p className="mt-1.5 text-sm text-rose-600">{error}</p>}
    </div>
  );
}

function TextArea({ label, error, ...props }: React.ComponentProps<"textarea"> & { label: string; error?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-stone-800">
        {label}
      </label>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cx(
          "mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-[0.9375rem] leading-6 text-stone-900 shadow-sm outline-none transition placeholder:text-stone-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-100",
          error ? "border-rose-400" : "border-stone-300",
        )}
        {...props}
      />
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
