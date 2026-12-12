"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { formatLocal } from "@/components/portal/local-time";
import { cx } from "@/components/marketing/ui";
import type { PortalSlotOffer } from "@/lib/portal/model";
import { pickInterviewSlot, respondToInterview } from "../../../actions";

const noSubscribe = () => () => {};

/** Offered times grouped by day, in the reader's time zone (UTC until hydrated). */
export function groupSlots(slots: string[], timeZone?: string): { day: string; slots: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const slot of [...slots].sort()) {
    const day = formatLocal(slot, "weekday-date", timeZone);
    groups.set(day, [...(groups.get(day) ?? []), slot]);
  }
  return [...groups].map(([day, list]) => ({ day, slots: list }));
}

/**
 * Pick one of the times the team offered, or ask for others. Booking is
 * checked again on the server, so a time someone else just took is refused
 * with a friendly message and the list refreshes.
 */
export function SlotPicker({ offer }: { offer: PortalSlotOffer }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const zone = hydrated ? undefined : "UTC";
  const [chosen, setChosen] = useState<string | null>(null);
  const [asking, setAsking] = useState(offer.slots.length === 0 && offer.candidate_response !== "reschedule_requested");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const asked = offer.candidate_response === "reschedule_requested";
  const panel = offer.panel.length > 1 ? `${offer.panel.slice(0, -1).join(", ")} and ${offer.panel.at(-1)}` : offer.panel[0];

  const book = () => {
    if (!chosen) return setError("Choose a time first.");
    setError(null);
    startTransition(async () => {
      const res = await pickInterviewSlot({ interviewId: offer.id, slot: chosen });
      if (res.error) {
        setError(res.error);
        if (res.slotTaken) setChosen(null);
      }
    });
  };

  const ask = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNoteError(null);
    startTransition(async () => {
      const res = await respondToInterview({ interviewId: offer.id, response: "reschedule_requested", note });
      if (res.fieldErrors?.note) setNoteError(res.fieldErrors.note);
      else if (res.error) setError(res.error);
      else setAsking(false);
    });
  };

  return (
    <article className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
      <h3 className="font-semibold text-stone-950">{offer.title}</h3>
      <p className="mt-1 text-sm text-stone-600">
        {offer.duration_minutes} min{panel ? ` with ${panel}` : ""}. Choose the time that suits you; times show in your time zone.
      </p>

      {asked && !asking && (
        <div role="status" className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-medium">You asked for other times.</p>
          {offer.candidate_note && <p className="mt-1 whitespace-pre-line text-amber-800">“{offer.candidate_note}”</p>}
          <p className="mt-1 text-amber-800">The team will send new times. {offer.slots.length > 0 && "You can still pick one below."}</p>
        </div>
      )}

      {!asking && offer.slots.length > 0 && (
        <fieldset className="mt-4">
          <legend className="sr-only">Available times</legend>
          <div className="space-y-4">
            {groupSlots(offer.slots, zone).map((g) => (
              <div key={g.day}>
                <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{g.day}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {g.slots.map((slot) => (
                    <label
                      key={slot}
                      className={cx(
                        "cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium ring-1 transition has-focus-visible:ring-2 has-focus-visible:ring-(--accent)",
                        chosen === slot ? "bg-(--accent) text-white ring-(--accent)" : "bg-white text-stone-800 ring-stone-300 hover:bg-stone-50",
                      )}
                    >
                      <input
                        type="radio"
                        name={`slot-${offer.id}`}
                        value={slot}
                        checked={chosen === slot}
                        onChange={() => {
                          setChosen(slot);
                          setError(null);
                        }}
                        className="sr-only"
                      />
                      <time dateTime={slot}>{formatLocal(slot, "time", zone)}</time>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={pending || !chosen}
              onClick={book}
              className="inline-flex h-9 items-center rounded-lg bg-(--accent) px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
            >
              {pending ? "Booking…" : "Book this time"}
            </button>
            <button type="button" onClick={() => setAsking(true)} className="px-2 text-sm font-medium text-stone-600 hover:text-stone-900">
              None of these work
            </button>
          </div>
        </fieldset>
      )}


      {asking && (
        <form className="mt-4" onSubmit={ask}>
          {offer.slots.length === 0 && (
            <p className="mb-3 text-sm text-stone-700">The times offered are no longer available. Let the team know what works for you.</p>
          )}
          <label htmlFor={`ask-${offer.id}`} className="text-sm text-stone-700">
            Which days and times work for you?
          </label>
          <textarea
            id={`ask-${offer.id}`}
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example: weekdays after 2pm, or Thursday morning"
            aria-invalid={noteError ? true : undefined}
            aria-describedby={noteError ? `ask-${offer.id}-error` : undefined}
            className={cx(
              "mt-1.5 w-full rounded-lg border bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:ring-2 focus:ring-(--accent)/20",
              noteError ? "border-red-400" : "border-stone-300",
            )}
          />
          {noteError && (
            <p id={`ask-${offer.id}-error`} className="mt-1 text-sm text-red-700">
              {noteError}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 items-center rounded-lg bg-(--accent) px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
            >
              {pending ? "Sending…" : "Send to the team"}
            </button>
            {offer.slots.length > 0 && (
              <button type="button" onClick={() => setAsking(false)} className="px-2 text-sm text-stone-500 hover:text-stone-800">
                Back to the times
              </button>
            )}
          </div>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </article>
  );
}
