"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { readAttribution } from "@/lib/marketing/attribution";
import { COMPANY_SIZES, HIRING_VOLUMES } from "@/lib/marketing/lead-options";
import type { LeadRequest } from "@/lib/marketing/leads";
import { cx } from "./ui";
import { turnstileHeaders, useTurnstile } from "@/components/security/turnstile";

type Kind = "demo" | "early_access";

const PLAN_LABELS: Record<string, string> = {
  starter: "Starter",
  growth: "Growth",
  enterprise: "Enterprise",
};

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

const noop = () => () => {};
function usePlanParam() {
  return useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get("plan"),
    () => null,
  );
}

export function LeadForm({ kind }: { kind: Kind }) {
  const router = useRouter();
  const turnstile = useTurnstile("lead");
  const planParam = usePlanParam();
  const plan = planParam && PLAN_LABELS[planParam] ? planParam : null;
  const [status, setStatus] = useState<"idle" | "submitting" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (k: string) => (form.get(k) as string | null) ?? undefined;
    const attribution = readAttribution();

    const payload: LeadRequest = {
      kind,
      email: get("email") ?? "",
      fullName: get("fullName"),
      company: get("company"),
      jobTitle: get("jobTitle"),
      companySize: get("companySize"),
      hiringVolume: get("hiringVolume"),
      currentAts: get("currentAts"),
      message: get("message"),
      plan: plan ?? undefined,
      website: get("website"),
      utm: attribution.utm,
      referrer: attribution.referrer,
      landingPath: attribution.landingPath,
      sourcePath: window.location.pathname + window.location.search,
    };

    setStatus("submitting");
    setError(null);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...turnstileHeaders(await turnstile.getToken()) },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Something went wrong. Please try again.");
      }
      window.dataLayer?.push({ event: "generate_lead", lead_kind: kind, plan: plan ?? undefined });
      router.push("/demo/thanks");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {kind === "early_access" && plan && (
        <p className="rounded-lg bg-brand-50 px-3.5 py-2.5 text-sm text-brand-800 ring-1 ring-brand-200">
          You&apos;re signing up for the <strong>{PLAN_LABELS[plan]}</strong> plan.
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" name="fullName" autoComplete="name" required />
        <Field label="Work email" name="email" type="email" autoComplete="email" required />
        <Field label="Company" name="company" autoComplete="organization" required />
        {kind === "demo" ? (
          <Field label="Job title" name="jobTitle" autoComplete="organization-title" />
        ) : (
          <Select label="Company size" name="companySize" options={COMPANY_SIZES} />
        )}
      </div>

      {kind === "demo" && (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select label="Company size" name="companySize" options={COMPANY_SIZES} required />
            <Select label="Hires in the next 12 months" name="hiringVolume" options={HIRING_VOLUMES} required />
          </div>
          <Field label="What do you use for hiring today?" name="currentAts" placeholder="Spreadsheets, another ATS, email…" />
          <div>
            <label htmlFor="message" className="block text-sm font-medium text-stone-800">
              What would you like to see? <span className="font-normal text-stone-400">(optional)</span>
            </label>
            <textarea
              id="message"
              name="message"
              rows={3}
              maxLength={4000}
              className="mt-1.5 block w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-stone-900 shadow-sm outline-none placeholder:text-stone-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-100"
              placeholder="e.g. Moving off spreadsheets, high-volume support hiring, custom application questions"
            />
          </div>
        </>
      )}

      {/* Honeypot: hidden from people and assistive tech. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 ring-1 ring-rose-200">
          {error}
        </p>
      )}

      {turnstile.widget}
      <button
        type="submit"
        disabled={status === "submitting"}
        className="flex h-12 w-full items-center justify-center rounded-lg bg-brand-600 px-6 font-medium text-white shadow-sm transition hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-60"
      >
        {status === "submitting" ? "Sending…" : kind === "demo" ? "Book my demo" : "Create my workspace"}
      </button>
      <p className="text-center text-xs leading-5 text-stone-500">
        {kind === "demo"
          ? "We'll reply within one business day with times that work. No sales sequence, no spam."
          : "Free while you set up. No credit card required."}
      </p>
    </form>
  );
}

const inputClass =
  "mt-1.5 block h-11 w-full rounded-lg border border-stone-300 bg-white px-3.5 text-stone-900 shadow-sm outline-none placeholder:text-stone-400 focus:border-brand-500 focus:ring-3 focus:ring-brand-100";

function Field({
  label,
  name,
  type = "text",
  required,
  autoComplete,
  placeholder,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  autoComplete?: string;
  placeholder?: string;
}) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-stone-800">
        {label}
        {!required && <span className="font-normal text-stone-400"> (optional)</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={type === "email" ? 320 : 200}
        className={inputClass}
      />
    </div>
  );
}

function Select({
  label,
  name,
  options,
  required,
}: {
  label: string;
  name: string;
  options: readonly string[];
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-stone-800">
        {label}
        {!required && <span className="font-normal text-stone-400"> (optional)</span>}
      </label>
      <select id={name} name={name} required={required} defaultValue="" className={cx(inputClass, "pr-8")}>
        <option value="" disabled>
          Select…
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
