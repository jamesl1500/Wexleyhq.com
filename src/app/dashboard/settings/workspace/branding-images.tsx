"use client";

import { useRef, useState, useTransition } from "react";
import { useToast } from "@/components/dashboard/toast";
import { Card, buttonClass } from "@/components/dashboard/ui";
import { cx } from "@/components/marketing/ui";
import {
  BRANDING_IMAGE_LIMITS,
  BRANDING_IMAGE_TYPES,
  accentHex,
  type Accent,
  type BrandingImageKind,
} from "@/lib/dashboard/settings";
import { createClient } from "@/lib/supabase/client";
import { removeBrandingImage, saveBrandingImage, startBrandingUpload } from "../../actions/branding";

const ACCEPT = Object.keys(BRANDING_IMAGE_TYPES).join(",");

/** Logo and cover photo for the careers pages and candidate emails. */
export function BrandingImages({
  orgName,
  accent,
  logoUrl,
  coverUrl,
}: {
  orgName: string;
  accent: Accent;
  logoUrl: string | null;
  coverUrl: string | null;
}) {
  const [logo, setLogo] = useState(logoUrl);
  const [cover, setCover] = useState(coverUrl);
  const color = accentHex(accent);

  return (
    <Card className="max-w-2xl animate-fade-up p-6 [animation-delay:60ms]">
      <h2 className="text-sm font-semibold text-stone-950">Logo and cover photo</h2>
      <p className="mt-1 text-sm text-stone-600">Shown on your careers page and in emails to candidates.</p>

      {/* What candidates see: the careers page header, with the logo over the cover. */}
      <div className="mt-5 overflow-hidden rounded-lg ring-1 ring-stone-200" aria-hidden="true">
        <div className="relative h-28 bg-stone-100 sm:h-36" style={cover ? undefined : { backgroundColor: `${color}1a` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a live preview of a fresh upload */}
          {cover && <img src={cover} alt="" className="size-full object-cover" />}
        </div>
        <div className="flex items-end gap-3 bg-white px-4 pb-3">
          <span className="relative z-10 -mt-7 flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-stone-200">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- a live preview of a fresh upload
              <img src={logo} alt="" className="size-full object-contain p-1" />
            ) : (
              <span className="flex size-full items-center justify-center text-lg font-semibold text-white" style={{ backgroundColor: color }}>
                {orgName.trim().charAt(0).toUpperCase()}
              </span>
            )}
          </span>
          <span className="truncate pb-0.5 text-sm font-semibold text-stone-900">{orgName}</span>
        </div>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <ImageSlot kind="logo" current={logo} onChange={setLogo} />
        <ImageSlot kind="cover" current={cover} onChange={setCover} />
      </div>
    </Card>
  );
}

function ImageSlot({
  kind,
  current,
  onChange,
}: {
  kind: BrandingImageKind;
  current: string | null;
  onChange: (url: string | null) => void;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [step, setStep] = useState<"uploading" | "removing" | null>(null);
  const { label, hint, maxBytes } = BRANDING_IMAGE_LIMITS[kind];
  const id = `branding-${kind}`;

  const upload = (file: File) => {
    setError(null);
    if (!(file.type in BRANDING_IMAGE_TYPES)) return setError("Use a PNG, JPG or WebP image.");
    if (file.size > maxBytes) return setError(`That file is too large. Use an image up to ${maxBytes / 1024 / 1024} MB.`);
    setStep("uploading");
    startTransition(async () => {
      try {
        const started = await startBrandingUpload({ kind, mimeType: file.type, size: file.size });
        if (started.error || !started.path || !started.token) throw new Error(started.error ?? "We couldn't start the upload.");
        const { error: uploadError } = await createClient()
          .storage.from("org-branding")
          .uploadToSignedUrl(started.path, started.token, file, { contentType: file.type });
        if (uploadError) throw new Error("The upload didn't finish. Please try again.");
        const saved = await saveBrandingImage({ kind, path: started.path });
        if (saved.error) throw new Error(saved.error);
        onChange(saved.url ?? null);
        toast.show({ message: `${label} updated` });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      } finally {
        setStep(null);
        if (input.current) input.current.value = "";
      }
    });
  };

  const remove = () => {
    setError(null);
    setStep("removing");
    startTransition(async () => {
      const res = await removeBrandingImage(kind);
      setStep(null);
      if (res.error) return setError(res.error);
      onChange(null);
      toast.show({ message: `${label} removed`, tone: "info" });
    });
  };

  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-stone-800">
        {label}
      </label>
      <p id={`${id}-hint`} className="mt-0.5 text-xs text-stone-500">
        {hint}
      </p>
      <input
        ref={input}
        id={id}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        disabled={pending}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={buttonClass.secondary} disabled={pending} onClick={() => input.current?.click()}>
          {step === "uploading" ? "Uploading…" : current ? "Replace" : "Upload"}
        </button>
        {current && (
          <button type="button" className={cx(buttonClass.ghost, "h-9")} disabled={pending} onClick={remove}>
            {step === "removing" ? "Removing…" : "Remove"}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
