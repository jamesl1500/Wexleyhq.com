import { z } from "zod";
import { HIRING_ROLES } from "@/lib/auth/onboarding";
import { MAX_MESSAGE, readRejectionMessage } from "./rejection";
import { INTERVIEW_DURATIONS, safeExternalUrl } from "./schemas";

/**
 * Workspace and profile settings: what each setting can hold, its defaults, and
 * readers that tolerate whatever is stored (jsonb is not schema-checked by the DB).
 */

/** Careers-page accent colours. A fixed list, so the colour is always one we've checked for contrast on white. */
export const ACCENTS = [
  { value: "indigo", label: "Indigo", hex: "#5a34eb" },
  { value: "blue", label: "Blue", hex: "#1d4ed8" },
  { value: "teal", label: "Teal", hex: "#0f766e" },
  { value: "green", label: "Green", hex: "#15803d" },
  { value: "amber", label: "Amber", hex: "#b45309" },
  { value: "rose", label: "Rose", hex: "#be123c" },
  { value: "slate", label: "Slate", hex: "#334155" },
] as const;
export type Accent = (typeof ACCENTS)[number]["value"];

export function accentHex(accent: string | null | undefined): string {
  return ACCENTS.find((a) => a.value === accent)?.hex ?? ACCENTS[0].hex;
}

const optionalUrl = z
  .string()
  .trim()
  .max(300, "Use 300 characters or fewer")
  .refine((v) => v === "" || safeExternalUrl(v) !== null, "Enter a full web address, like https://acme.com")
  .transform((v) => (v === "" ? null : safeExternalUrl(v)));

export const workspaceSettingsSchema = z.object({
  name: z.string().trim().min(1, "Enter your company's name").max(120, "Use 120 characters or fewer"),
  website: optionalUrl,
  intro: z.string().trim().max(600, "Use 600 characters or fewer"),
  accent: z.enum(ACCENTS.map((a) => a.value) as [Accent, ...Accent[]]),
  showSalary: z.boolean(),
  showResponseRecord: z.boolean().optional().default(false),
  defaultInterviewMinutes: z.coerce
    .number()
    .refine((n) => (INTERVIEW_DURATIONS as readonly number[]).includes(n), "Choose a length from the list"),
  /** Empty means the default message. */
  rejectionMessage: z.string().trim().max(MAX_MESSAGE, "Use 2,000 characters or fewer").optional().default(""),
});
export type WorkspaceSettingsInput = z.input<typeof workspaceSettingsSchema>;

export type Branding = {
  accent: Accent;
  intro: string;
  website: string | null;
  /** Storage paths in the public org-branding bucket, and their public URLs. */
  logoPath: string | null;
  coverPath: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
};

// ---------------------------------------------------------------------------
// Logo and cover photo
// ---------------------------------------------------------------------------

export const BRANDING_BUCKET = "org-branding";
export type BrandingImageKind = "logo" | "cover";
export const BRANDING_IMAGE_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
export type BrandingImageType = keyof typeof BRANDING_IMAGE_TYPES;
export const BRANDING_IMAGE_LIMITS: Record<BrandingImageKind, { maxBytes: number; label: string; hint: string }> = {
  logo: { maxBytes: 2 * 1024 * 1024, label: "Logo", hint: "PNG, JPG or WebP, up to 2 MB. A square logo on a transparent or white background looks best." },
  cover: { maxBytes: 5 * 1024 * 1024, label: "Cover photo", hint: "PNG, JPG or WebP, up to 5 MB. Wide images work best: at least 1600 × 500." },
};

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const IMAGE_PATH = new RegExp(`^(${UUID})/(logo|cover)-${UUID}\\.(png|jpg|webp)$`);

/**
 * A stored image path, if it's one the app could have written for this kind
 * (and this workspace, when given). branding is admin-writable jsonb, so
 * anything else is ignored.
 */
export function readImagePath(raw: unknown, kind: BrandingImageKind, orgId?: string): string | null {
  if (typeof raw !== "string") return null;
  const m = IMAGE_PATH.exec(raw);
  if (!m || m[2] !== kind || (orgId && m[1] !== orgId.toLowerCase())) return null;
  return raw;
}

/** The public URL of an image in the branding bucket. */
export function brandingImageUrl(path: string | null): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!path || !base) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${BRANDING_BUCKET}/${path}`;
}
export type WorkspaceSettings = { showSalary: boolean; showResponseRecord: boolean; defaultInterviewMinutes: number; rejectionMessage: string };

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};

export function readBranding(raw: unknown, orgId?: string): Branding {
  const b = obj(raw);
  const logoPath = readImagePath(b.logo_path, "logo", orgId);
  const coverPath = readImagePath(b.cover_path, "cover", orgId);
  return {
    accent: ACCENTS.some((a) => a.value === b.accent) ? (b.accent as Accent) : "indigo",
    intro: typeof b.intro === "string" ? b.intro.slice(0, 600) : "",
    website: safeExternalUrl(b.website),
    logoPath,
    coverPath,
    logoUrl: brandingImageUrl(logoPath),
    coverUrl: brandingImageUrl(coverPath),
  };
}

export function readWorkspaceSettings(raw: unknown): WorkspaceSettings {
  const s = obj(raw);
  const minutes = Number(s.default_interview_minutes);
  return {
    showSalary: s.show_salary !== false,
    // Off until an admin chooses to publish it.
    showResponseRecord: s.show_response_record === true,
    defaultInterviewMinutes: (INTERVIEW_DURATIONS as readonly number[]).includes(minutes) ? minutes : 45,
    rejectionMessage: readRejectionMessage(s.rejection_message),
  };
}

const hiringRoles = HIRING_ROLES.map((r) => r.value) as [string, ...string[]];

export const profileSettingsSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  hiringRole: z.enum(hiringRoles, { error: "Choose the closest match" }),
});
export type ProfileSettingsInput = z.input<typeof profileSettingsSchema>;
