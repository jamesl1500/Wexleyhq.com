"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/dashboard/dialog";
import { useToast } from "@/components/dashboard/toast";
import { buttonClass, selectClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import { sameFilters, viewHref, type ViewFilters } from "@/lib/dashboard/views";
import { deleteView, saveView } from "../actions/views";

export type SavedView = {
  id: string;
  name: string;
  shared: boolean;
  mine: boolean;
  ownerName: string | null;
  filters: ViewFilters;
};

/** Saved filter sets for the candidates list: one click to open, one to save the current filters. */
export function SavedViews({ views, current, canDeleteShared }: { views: SavedView[]; current: ViewFilters; canDeleteShared: boolean }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const filtered = Boolean(current.q || current.stage || current.job);
  const alreadySaved = views.some((v) => v.mine && sameFilters(v.filters, current));

  const remove = (view: SavedView) => {
    if (!window.confirm(`Delete the view “${view.name}”?${view.shared ? " Teammates will lose it too." : ""}`)) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteView(view.id);
      if (res.error) setError(res.error);
      else toast.show({ message: `Deleted “${view.name}”`, tone: "info" });
    });
  };

  if (views.length === 0 && !filtered) return null;

  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-center gap-1.5" role="list" aria-label="Saved views">
        <span className="mr-1 text-xs font-medium text-stone-500">Views</span>
        {views.map((v) => {
          const active = sameFilters(v.filters, current);
          return (
            <span
              key={v.id}
              role="listitem"
              className={cx(
                "group inline-flex items-center rounded-md text-sm ring-1 transition",
                active ? "bg-brand-50 text-brand-900 ring-brand-300" : "bg-white text-stone-700 ring-stone-200 hover:ring-stone-300",
              )}
            >
              <Link
                href={viewHref(v.filters)}
                aria-current={active ? "page" : undefined}
                title={v.ownerName ? `Shared by ${v.ownerName}` : v.shared ? "Shared with your team" : "Only you see this view"}
                className="px-2.5 py-1 font-medium"
              >
                {v.name}
                {v.shared && (
                  <span className="ml-1.5 text-xs font-normal text-stone-500">{v.ownerName ? `· ${v.ownerName.split(" ")[0]}` : "· shared"}</span>
                )}
              </Link>
              {(v.mine || (v.shared && canDeleteShared)) && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => remove(v)}
                  aria-label={`Delete view ${v.name}`}
                  className="mr-1 rounded px-1 text-stone-400 transition hover:bg-stone-100 hover:text-rose-600"
                >
                  ×
                </button>
              )}
            </span>
          );
        })}
        {filtered && !alreadySaved && (
          <button type="button" onClick={() => setSaving(true)} className={cx(buttonClass.ghost, "h-7 text-brand-700")}>
            + Save this view
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm text-rose-600">
          {error}
        </p>
      )}
      <Dialog open={saving} onClose={() => setSaving(false)} title="Save this view" description="Keep these filters one click away.">
        {saving && (
          <SaveViewForm
            filters={current}
            onDone={(name) => {
              setSaving(false);
              toast.show({ message: `Saved “${name}”` });
            }}
          />
        )}
      </Dialog>
    </div>
  );
}

function SaveViewForm({ filters, onDone }: { filters: ViewFilters; onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await saveView({ name, shared, filters });
      if (res.fieldErrors?.name) setError(res.fieldErrors.name);
      else if (res.error) setError(res.error);
      else onDone(name.trim());
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="view-name" className="text-sm font-medium text-stone-800">
          Name
        </label>
        <input
          id="view-name"
          data-autofocus
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Engineering screens"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "view-name-error" : undefined}
          className={cx(selectClass, "mt-1 w-full pr-3")}
        />
        {error && (
          <p id="view-name-error" role="alert" className="mt-1 text-sm text-rose-600">
            {error}
          </p>
        )}
      </div>
      <label className="flex items-start gap-2.5 text-sm text-stone-700">
        <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
        <span>
          Share with the team
          <span className="block text-xs text-stone-500">Everyone who can see candidates gets this view.</span>
        </span>
      </label>
      <div className="flex justify-end">
        <button type="submit" disabled={pending} className={buttonClass.primary}>
          {pending ? "Saving…" : "Save view"}
        </button>
      </div>
    </form>
  );
}
