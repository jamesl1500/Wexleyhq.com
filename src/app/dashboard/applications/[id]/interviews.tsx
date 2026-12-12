"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Alert } from "@/components/auth/form";
import { Dialog } from "@/components/dashboard/dialog";
import { LocalTime } from "@/components/dashboard/motion";
import { useToast } from "@/components/dashboard/toast";
import { Avatar, buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { ROLE_LABELS, type Role } from "@/lib/dashboard/permissions";
import {
  INTERVIEW_DURATIONS,
  MAX_SLOTS,
  RECOMMENDATIONS,
  SCORECARD_CRITERIA,
  averageRating,
  type CriterionKey,
} from "@/lib/dashboard/schemas";
import { cancelInterview, offerInterviewSlots, scheduleInterview, submitScorecard } from "../../actions/interviews";

export type ScorecardView = {
  id: string;
  /** Null once they've deleted their account. */
  author_id: string | null;
  authorName: string;
  ratings: unknown;
  recommendation: string | null;
  notes: string | null;
  submitted_at: string | null;
};
export type InterviewView = {
  id: string;
  title: string;
  scheduled_at: string | null;
  duration_minutes: number;
  meeting_url: string | null;
  interviewers: { id: string; name: string }[];
  scorecards: ScorecardView[];
  candidate_response?: string | null;
  candidate_note?: string | null;
  /** Times offered to the candidate, while they haven't picked one. */
  slot_options?: string[];
};
export type TeamOption = { id: string; name: string; email: string; role: Role };

export const RECOMMENDATION_STYLES: Record<string, string> = {
  strong_yes: "bg-emerald-600 text-white",
  yes: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200",
  no: "bg-rose-50 text-rose-800 ring-1 ring-rose-200",
  strong_no: "bg-rose-600 text-white",
};
const RECOMMENDATION_LABEL = Object.fromEntries(RECOMMENDATIONS.map((r) => [r.value, r.label])) as Record<string, string>;

export function RecommendationPill({ value }: { value: string | null }) {
  if (!value || !RECOMMENDATION_LABEL[value]) return null;
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", RECOMMENDATION_STYLES[value])}>
      {RECOMMENDATION_LABEL[value]}
    </span>
  );
}

/** What the candidate said in the portal: confirmed, or asked for another time. */
function CandidateResponse({ response, note }: { response: string | null; note: string | null }) {
  if (response === "confirmed") {
    return <p className="mt-1.5 text-xs font-medium text-emerald-700">✓ Candidate confirmed</p>;
  }
  if (response === "reschedule_requested") {
    return (
      <div className="mt-1.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 ring-1 ring-amber-200">
        <span className="font-medium">Candidate asked for another time.</span>
        {note && <span className="mt-0.5 block whitespace-pre-line">“{note}”</span>}
      </div>
    );
  }
  return <p className="mt-1.5 text-xs text-stone-400">Waiting for the candidate to confirm</p>;
}

export function InterviewsPanel({
  applicationId,
  candidateName,
  interviews,
  team,
  canSchedule,
  currentUserId,
  now,
  defaultDuration = 45,
  scorecardsEnabled = true,
}: {
  applicationId: string;
  candidateName: string;
  interviews: InterviewView[];
  team: TeamOption[];
  canSchedule: boolean;
  /** False on Starter: submitted scorecards stay readable, new ones need an upgrade. */
  scorecardsEnabled?: boolean;
  currentUserId: string;
  now: string;
  /** Workspace default for new interviews, in minutes. */
  defaultDuration?: number;
}) {
  const toast = useToast();
  const [scheduling, setScheduling] = useState(false);
  const [scoring, setScoring] = useState<InterviewView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, startCancel] = useTransition();
  const nowDate = new Date(now);

  const allCards = interviews.flatMap((i) => i.scorecards.filter((c) => c.submitted_at));
  const tally = RECOMMENDATIONS.map((r) => ({ ...r, n: allCards.filter((c) => c.recommendation === r.value).length }));

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-stone-950">Interviews</h2>
        {canSchedule && (
          <button type="button" className={buttonClass.secondary} onClick={() => setScheduling(true)}>
            <span aria-hidden="true">+</span> Schedule
          </button>
        )}
      </div>

      {allCards.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
          <span className="font-medium text-stone-800">
            {allCards.length} {allCards.length === 1 ? "scorecard" : "scorecards"}:
          </span>
          {tally
            .filter((t) => t.n > 0)
            .map((t) => (
              <span key={t.value} className="flex items-center gap-1">
                <RecommendationPill value={t.value} /> ×{t.n}
              </span>
            ))}
        </div>
      )}

      {error && (
        <div className="mt-3">
          <Alert>{error}</Alert>
        </div>
      )}

      <ul className="mt-3 space-y-3">
        {interviews.map((iv, idx) => {
          const past = iv.scheduled_at ? new Date(iv.scheduled_at) < nowDate : false;
          const offered = !iv.scheduled_at && (iv.slot_options?.length ?? 0) > 0;
          const mine = iv.interviewers.some((p) => p.id === currentUserId);
          const myCard = iv.scorecards.find((c) => c.author_id === currentUserId);
          return (
            <li
              key={iv.id}
              className="animate-fade-up rounded-lg p-3 ring-1 ring-stone-200 transition hover:ring-stone-300"
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-stone-900">
                    {iv.title}
                    {offered ? (
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[0.6875rem] font-medium text-amber-800">Waiting for a pick</span>
                    ) : past ? (
                      <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[0.6875rem] font-medium text-stone-500">Done</span>
                    ) : (
                      <span className="rounded-full bg-brand-50 px-1.5 py-0.5 text-[0.6875rem] font-medium text-brand-700">Upcoming</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {iv.scheduled_at ? (
                      <LocalTime iso={iv.scheduled_at} />
                    ) : offered ? (
                      `${iv.slot_options!.length} ${iv.slot_options!.length === 1 ? "time" : "times"} offered`
                    ) : (
                      "Time not set"
                    )}{" "}
                    · {iv.duration_minutes} min
                  </p>
                  {offered && (
                    <ul className="mt-1.5 flex flex-wrap gap-1">
                      {iv.slot_options!.map((s) => (
                        <li
                          key={s}
                          className={cx(
                            "rounded-md px-1.5 py-0.5 text-[0.6875rem] ring-1",
                            new Date(s) < nowDate ? "text-stone-400 line-through ring-stone-200" : "text-stone-700 ring-stone-200",
                          )}
                        >
                          <LocalTime iso={s} />
                        </li>
                      ))}
                    </ul>
                  )}
                  {offered && iv.candidate_response === "reschedule_requested" && (
                    <CandidateResponse response="reschedule_requested" note={iv.candidate_note ?? null} />
                  )}
                  {!past && !offered && <CandidateResponse response={iv.candidate_response ?? null} note={iv.candidate_note ?? null} />}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {iv.meeting_url && !past && (
                    <a href={iv.meeting_url} target="_blank" rel="noopener noreferrer" className={cx(buttonClass.ghost, "text-brand-700")}>
                      Join ↗
                    </a>
                  )}
                  {canSchedule && (
                    <button
                      type="button"
                      disabled={cancelling}
                      className={cx(buttonClass.ghost, "text-stone-400 hover:text-rose-600")}
                      onClick={() => {
                        if (!window.confirm(`Cancel “${iv.title}”? Interviewers lose access if this was their only interview.`)) return;
                        setError(null);
                        startCancel(async () => {
                          const res = await cancelInterview(iv.id, browserTimeZone());
                          if (res.error) setError(res.error);
                          else toast.show({ message: `Cancelled ${iv.title}`, tone: "info" });
                        });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2 flex items-center gap-1.5">
                <div className="flex -space-x-1.5">
                  {iv.interviewers.map((p) => (
                    <span key={p.id} title={p.name} className="rounded-full ring-2 ring-white">
                      <Avatar name={p.name} className="size-6 text-[0.625rem]" />
                    </span>
                  ))}
                </div>
                <span className="truncate text-xs text-stone-500">{iv.interviewers.map((p) => p.name).join(", ")}</span>
              </div>

              {iv.scorecards.filter((c) => c.submitted_at).length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-stone-100 pt-3">
                  {iv.scorecards
                    .filter((c) => c.submitted_at)
                    .map((c) => (
                      <ScorecardSummary key={c.id} card={c} />
                    ))}
                </ul>
              )}

              {mine && !scorecardsEnabled && (
                <p className="mt-3 text-xs text-stone-500">
                  Scorecards are on Essentials and up.{" "}
                  <Link href="/dashboard/settings/billing" className="font-medium text-brand-700 hover:underline">
                    See plans
                  </Link>
                </p>
              )}
              {mine && scorecardsEnabled && (
                <button
                  type="button"
                  onClick={() => setScoring(iv)}
                  className={cx(myCard ? buttonClass.ghost : buttonClass.primary, "mt-3 w-full", !myCard && "h-8")}
                >
                  {myCard ? "Edit your scorecard" : "Submit your scorecard"}
                </button>
              )}
            </li>
          );
        })}
        {interviews.length === 0 && (
          <li className="rounded-lg border border-dashed border-stone-200 px-3 py-6 text-center text-sm text-stone-500">
            No interviews yet.
            {canSchedule && " Schedule one to bring in your interviewers."}
          </li>
        )}
      </ul>

      {canSchedule && (
        <Dialog
          open={scheduling}
          onClose={() => setScheduling(false)}
          title="Schedule an interview"
          description={`With ${candidateName}. Interviewers get access to this candidate.`}
        >
          <ScheduleForm
            applicationId={applicationId}
            team={team}
            defaultDuration={defaultDuration}
            onDone={(title, offered) => {
              setScheduling(false);
              toast.show({ message: offered ? `Sent the times for ${title} to ${candidateName}` : `Scheduled ${title}` });
            }}
          />
        </Dialog>
      )}

      <Dialog
        open={scoring !== null}
        onClose={() => setScoring(null)}
        title={scoring ? `Scorecard: ${scoring.title}` : "Scorecard"}
        description={`Your feedback on ${candidateName}. Other interviewers can't see it; staff can.`}
        size="lg"
      >
        {scoring && (
          <ScorecardForm
            interviewId={scoring.id}
            existing={scoring.scorecards.find((c) => c.author_id === currentUserId) ?? null}
            onDone={() => {
              setScoring(null);
              toast.show({ message: "Scorecard saved. Thank you!" });
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function ScorecardSummary({ card }: { card: ScorecardView }) {
  const [open, setOpen] = useState(false);
  const avg = averageRating(card.ratings);
  const ratings = (card.ratings && typeof card.ratings === "object" ? card.ratings : {}) as Record<string, unknown>;
  return (
    <li className="text-sm">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 text-left">
        <Avatar name={card.authorName} className="size-6 text-[0.625rem]" />
        <span className="min-w-0 flex-1 truncate font-medium text-stone-800">{card.authorName}</span>
        {avg !== null && <span className="text-xs text-stone-500 tabular-nums">{avg.toFixed(1)} / 4</span>}
        <RecommendationPill value={card.recommendation} />
        <span aria-hidden="true" className={cx("text-stone-400 transition-transform", open && "rotate-90")}>
          ›
        </span>
      </button>
      {open && (
        <div className="mt-2 animate-fade-up space-y-2 pl-8">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            {SCORECARD_CRITERIA.map((c) => (
              <div key={c.key} className="flex items-center justify-between gap-2">
                <dt className="text-stone-500">{c.label}</dt>
                <dd>
                  <Stars value={typeof ratings[c.key] === "number" ? (ratings[c.key] as number) : 0} />
                </dd>
              </div>
            ))}
          </dl>
          {card.notes && <p className="text-sm leading-6 whitespace-pre-line text-stone-700">{card.notes}</p>}
        </div>
      )}
    </li>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="flex gap-0.5" aria-label={value ? `${value} of 4` : "Not rated"}>
      {[1, 2, 3, 4].map((n) => (
        <span key={n} aria-hidden="true" className={cx("size-2 rounded-full", n <= value ? "bg-brand-500" : "bg-stone-200")} />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Schedule
// ---------------------------------------------------------------------------

const validWhen = (v: string) => v.length > 0 && !Number.isNaN(new Date(v).getTime());

const scheduleForm = z
  .object({
    title: z.string().trim().min(1, "Name the interview").max(120, "Use 120 characters or fewer"),
    /** Set one time, or offer several for the candidate to pick from. */
    mode: z.enum(["time", "offer"]),
    when: z.string(),
    slots: z.array(z.object({ value: z.string() })),
    durationMinutes: z.string(),
    interviewerIds: z.array(z.string()).min(1, "Choose at least one interviewer"),
    meetingUrl: z.string().trim().max(500, "Use 500 characters or fewer"),
    notifyCandidate: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.mode === "time") {
      if (!validWhen(v.when)) ctx.addIssue({ code: "custom", path: ["when"], message: "Pick a date and time" });
      return;
    }
    v.slots.forEach((s, i) => {
      if (!validWhen(s.value)) ctx.addIssue({ code: "custom", path: ["slots", i, "value"], message: "Pick a date and time" });
    });
    const times = v.slots.map((s) => new Date(s.value).getTime());
    if (new Set(times).size !== times.length) ctx.addIssue({ code: "custom", path: ["slots"], message: "Each time can only be offered once" });
  });
type ScheduleValues = z.infer<typeof scheduleForm>;

/** "2026-12-15T15:00" for a datetime-local input, rounded up to the next half hour, `days` from now. */
function defaultWhen(days = 1) {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const SERVER_FIELD: Record<string, keyof ScheduleValues> = { scheduledAt: "when" };

function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

export function ScheduleForm({
  applicationId,
  team,
  onDone,
  defaultDuration = 45,
}: {
  applicationId: string;
  team: TeamOption[];
  onDone: (title: string, offered: boolean) => void;
  defaultDuration?: number;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ScheduleValues>({
    resolver: zodResolver(scheduleForm),
    defaultValues: {
      title: "Interview",
      mode: "time",
      when: defaultWhen(),
      slots: [{ value: defaultWhen(1) }, { value: defaultWhen(2) }, { value: defaultWhen(3) }],
      durationMinutes: String(defaultDuration),
      interviewerIds: [],
      meetingUrl: "",
      notifyCandidate: true,
    },
  });
  const [chosen, mode] = useWatch({ control, name: ["interviewerIds", "mode"] });
  const slots = useFieldArray({ control, name: "slots" });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    if (v.mode === "offer") {
      const res = await offerInterviewSlots({
        applicationId,
        title: v.title,
        slots: v.slots.map((s) => new Date(s.value).toISOString()),
        durationMinutes: Number(v.durationMinutes),
        interviewerIds: v.interviewerIds,
        meetingUrl: v.meetingUrl,
        timeZone: browserTimeZone(),
      });
      if (res.fieldErrors) {
        Object.entries(res.fieldErrors).forEach(([k, message], i) =>
          setError(k === "slots" ? "slots" : (k as keyof ScheduleValues), { type: "server", message }, { shouldFocus: i === 0 }),
        );
        return;
      }
      if (res.error) setFormError(res.error);
      else onDone(v.title.trim(), true);
      return;
    }
    const res = await scheduleInterview({
      applicationId,
      title: v.title,
      // The input is in the browser's time zone; send an absolute instant.
      scheduledAt: new Date(v.when).toISOString(),
      durationMinutes: Number(v.durationMinutes),
      interviewerIds: v.interviewerIds,
      meetingUrl: v.meetingUrl,
      notifyCandidate: v.notifyCandidate,
      // Emails show the time in the scheduler's zone; the calendar invite adapts to each reader.
      timeZone: browserTimeZone(),
    });
    if (res.fieldErrors) {
      Object.entries(res.fieldErrors).forEach(([k, message], i) =>
        setError(SERVER_FIELD[k] ?? (k as keyof ScheduleValues), { type: "server", message }, { shouldFocus: i === 0 }),
      );
      return;
    }
    if (res.error) setFormError(res.error);
    else onDone(v.title.trim(), false);
  });

  const field = "mt-1.5 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-100";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert>{formError}</Alert>}
      <div>
        <label htmlFor="iv-title" className="text-sm font-medium text-stone-800">
          Title
        </label>
        <input
          id="iv-title"
          data-autofocus
          className={cx(field, errors.title ? "border-rose-400" : "border-stone-300")}
          aria-invalid={errors.title ? true : undefined}
          {...register("title")}
        />
        <FieldError message={errors.title?.message} />
      </div>
      <fieldset>
        <legend className="sr-only">How to set the time</legend>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-stone-100 p-1 text-sm">
          {(
            [
              ["time", "Set a time"],
              ["offer", "Let the candidate choose"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={cx(
                "cursor-pointer rounded-md px-3 py-1.5 text-center font-medium transition has-focus-visible:ring-2 has-focus-visible:ring-brand-300",
                mode === value ? "bg-white text-stone-950 shadow-xs" : "text-stone-600 hover:text-stone-900",
              )}
            >
              <input type="radio" value={value} className="sr-only" {...register("mode")} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
        {mode === "time" ? (
          <div>
            <label htmlFor="iv-when" className="text-sm font-medium text-stone-800">
              Date and time <span className="font-normal text-stone-500">(your time zone)</span>
            </label>
            <input
              id="iv-when"
              type="datetime-local"
              className={cx(field, errors.when ? "border-rose-400" : "border-stone-300")}
              aria-invalid={errors.when ? true : undefined}
              {...register("when")}
            />
            <FieldError message={errors.when?.message} />
          </div>
        ) : (
          <fieldset>
            <legend className="text-sm font-medium text-stone-800">
              Times to offer <span className="font-normal text-stone-500">(your time zone)</span>
            </legend>
            <ul className="mt-1.5 space-y-2">
              {slots.fields.map((f, i) => (
                <li key={f.id} className="flex items-start gap-2">
                  <div className="flex-1">
                    <input
                      type="datetime-local"
                      aria-label={`Time ${i + 1}`}
                      className={cx(field, "mt-0", errors.slots?.[i]?.value ? "border-rose-400" : "border-stone-300")}
                      aria-invalid={errors.slots?.[i]?.value ? true : undefined}
                      {...register(`slots.${i}.value`)}
                    />
                    <FieldError message={errors.slots?.[i]?.value?.message} />
                  </div>
                  {slots.fields.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove time ${i + 1}`}
                      onClick={() => slots.remove(i)}
                      className={cx(buttonClass.ghost, "h-[2.375rem] text-stone-400 hover:text-rose-600")}
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <FieldError message={errors.slots?.message ?? errors.slots?.root?.message} />
            {slots.fields.length < MAX_SLOTS && (
              <button
                type="button"
                className={cx(buttonClass.ghost, "mt-1 -ml-2.5 text-brand-700")}
                onClick={() => slots.append({ value: defaultWhen(slots.fields.length + 1) })}
              >
                + Add a time
              </button>
            )}
            <p className="mt-1 text-xs text-stone-500">
              The candidate picks one in their portal. Times stop showing once they&apos;re within an hour, or if someone on the panel gets booked then.
            </p>
          </fieldset>
        )}
        <div>
          <label htmlFor="iv-duration" className="text-sm font-medium text-stone-800">
            Length
          </label>
          <select id="iv-duration" className={cx(selectClass, "mt-1.5 h-[2.375rem] w-full")} {...register("durationMinutes")}>
            {INTERVIEW_DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d < 60 ? `${d} min` : `${d / 60} hr${d > 60 ? "s" : ""}`}
              </option>
            ))}
          </select>
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-stone-800">
          Interviewers <span className="font-normal text-stone-500">({chosen.length} selected)</span>
        </legend>
        <div className="mt-1.5 max-h-52 space-y-1 overflow-y-auto rounded-lg p-1 ring-1 ring-stone-200">
          {team.map((m) => {
            const on = chosen.includes(m.id);
            return (
              <label
                key={m.id}
                className={cx(
                  "flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2 text-sm transition-colors",
                  on ? "bg-brand-50" : "hover:bg-stone-50",
                )}
              >
                <input type="checkbox" value={m.id} className="size-4 accent-brand-600" {...register("interviewerIds")} />
                <Avatar name={m.name} className="size-6 text-[0.625rem]" />
                <span className="min-w-0 flex-1 truncate text-stone-900">{m.name}</span>
                <span className="shrink-0 text-xs text-stone-500">{ROLE_LABELS[m.role]}</span>
              </label>
            );
          })}
        </div>
        <FieldError message={errors.interviewerIds?.message} />
      </fieldset>
      <div>
        <label htmlFor="iv-url" className="text-sm font-medium text-stone-800">
          Meeting link <span className="font-normal text-stone-500">(optional)</span>
        </label>
        <input
          id="iv-url"
          type="url"
          placeholder="https://meet.google.com/…"
          className={cx(field, errors.meetingUrl ? "border-rose-400" : "border-stone-300")}
          aria-invalid={errors.meetingUrl ? true : undefined}
          {...register("meetingUrl")}
        />
        <FieldError message={errors.meetingUrl?.message} />
      </div>
      {mode === "time" ? (
        <label className="flex items-start gap-2.5 text-sm text-stone-700">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" {...register("notifyCandidate")} />
          <span>
            Email the candidate a calendar invite
            <span className="block text-xs text-stone-500">Interviewers always get one.</span>
          </span>
        </label>
      ) : (
        <p className="text-xs text-stone-500">
          We&apos;ll email the candidate the times. Everyone gets a calendar invite once they pick one.
        </p>
      )}
      <div className="flex justify-end gap-2 pt-1">
        <button type="submit" disabled={isSubmitting} className={buttonClass.primary}>
          {isSubmitting ? (mode === "offer" ? "Sending…" : "Scheduling…") : mode === "offer" ? "Send times to candidate" : "Schedule interview"}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Scorecard
// ---------------------------------------------------------------------------

const scoreForm = z.object({
  ratings: z.record(z.string(), z.number()),
  recommendation: z.string().min(1, "Choose a recommendation"),
  notes: z.string().max(5000, "Use 5,000 characters or fewer"),
});
type ScoreValues = z.infer<typeof scoreForm>;

export function ScorecardForm({
  interviewId,
  existing,
  onDone,
}: {
  interviewId: string;
  existing: ScorecardView | null;
  onDone: () => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const initialRatings = Object.fromEntries(
    SCORECARD_CRITERIA.map((c) => {
      const v = (existing?.ratings as Record<string, unknown> | null)?.[c.key];
      return [c.key, typeof v === "number" ? v : 0];
    }),
  ) as Record<CriterionKey, number>;
  const rated = (key: CriterionKey) => ratings[key] ?? 0;
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ScoreValues>({
    resolver: zodResolver(scoreForm),
    defaultValues: {
      ratings: initialRatings,
      recommendation: existing?.recommendation ?? "",
      notes: existing?.notes ?? "",
    },
  });
  const ratings = useWatch({ control, name: "ratings" });
  const recommendation = useWatch({ control, name: "recommendation" });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    const res = await submitScorecard({ interviewId, ratings: v.ratings, recommendation: v.recommendation, notes: v.notes });
    if (res.fieldErrors) {
      setFormError(Object.values(res.fieldErrors)[0] ?? "Check the form and try again.");
      return;
    }
    if (res.error) setFormError(res.error);
    else onDone();
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <Alert>{formError}</Alert>}
      <div className="space-y-3">
        {SCORECARD_CRITERIA.map((c) => (
          <div key={c.key} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-stone-900">{c.label}</p>
              <p className="text-xs text-stone-500">{c.hint}</p>
            </div>
            <div role="radiogroup" aria-label={c.label} className="flex gap-1">
              {[1, 2, 3, 4].map((n) => {
                const on = rated(c.key) >= n;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={rated(c.key) === n}
                    aria-label={`${n} of 4`}
                    onClick={() => setValue(`ratings.${c.key}`, rated(c.key) === n ? 0 : n, { shouldDirty: true })}
                    className={cx(
                      "flex size-9 items-center justify-center rounded-lg text-sm font-semibold ring-1 transition duration-150 active:scale-90",
                      on ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-stone-500 ring-stone-200 hover:ring-brand-300",
                    )}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <p className="text-xs text-stone-500">1 = poor, 4 = excellent. Click a rating again to clear it.</p>
      </div>

      <fieldset>
        <legend className="text-sm font-medium text-stone-900">Overall recommendation</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {RECOMMENDATIONS.map((r) => (
            <label
              key={r.value}
              className={cx(
                "flex cursor-pointer items-center justify-center rounded-lg px-3 py-2.5 text-sm font-medium ring-1 transition duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500",
                recommendation === r.value ? cx(RECOMMENDATION_STYLES[r.value], "scale-[1.03] shadow-sm") : "bg-white text-stone-700 ring-stone-200 hover:bg-stone-50",
              )}
            >
              <input type="radio" value={r.value} className="sr-only" {...register("recommendation")} />
              {r.label}
            </label>
          ))}
        </div>
        <FieldError message={errors.recommendation?.message} />
      </fieldset>

      <div>
        <label htmlFor="sc-notes" className="text-sm font-medium text-stone-900">
          Notes <span className="font-normal text-stone-500">(evidence for your ratings)</span>
        </label>
        <textarea
          id="sc-notes"
          rows={5}
          placeholder="What did they do well? Where did they struggle? Quote specifics."
          className="mt-1.5 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm leading-6 text-stone-900 shadow-sm outline-none focus:border-brand-500 focus:ring-3 focus:ring-brand-100"
          {...register("notes")}
        />
        <FieldError message={errors.notes?.message} />
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={isSubmitting} className={buttonClass.primary}>
          {isSubmitting ? "Saving…" : existing ? "Update scorecard" : "Submit scorecard"}
        </button>
      </div>
    </form>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 animate-fade-in text-sm text-rose-600">
      {message}
    </p>
  );
}
