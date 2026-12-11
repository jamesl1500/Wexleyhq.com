import { z } from "zod";
import { HIRING_ROLES } from "@/lib/auth/onboarding";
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
  defaultInterviewMinutes: z.coerce
    .number()
    .refine((n) => (INTERVIEW_DURATIONS as readonly number[]).includes(n), "Choose a length from the list"),
});
export type WorkspaceSettingsInput = z.input<typeof workspaceSettingsSchema>;

export type Branding = { accent: Accent; intro: string; website: string | null };
export type WorkspaceSettings = { showSalary: boolean; defaultInterviewMinutes: number };

const obj = (raw: unknown): Record<string, unknown> =>
  raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};

export function readBranding(raw: unknown): Branding {
  const b = obj(raw);
  return {
    accent: ACCENTS.some((a) => a.value === b.accent) ? (b.accent as Accent) : "indigo",
    intro: typeof b.intro === "string" ? b.intro.slice(0, 600) : "",
    website: safeExternalUrl(b.website),
  };
}

export function readWorkspaceSettings(raw: unknown): WorkspaceSettings {
  const s = obj(raw);
  const minutes = Number(s.default_interview_minutes);
  return {
    showSalary: s.show_salary !== false,
    defaultInterviewMinutes: (INTERVIEW_DURATIONS as readonly number[]).includes(minutes) ? minutes : 45,
  };
}

const hiringRoles = HIRING_ROLES.map((r) => r.value) as [string, ...string[]];

export const profileSettingsSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name").max(120, "Use 120 characters or fewer"),
  hiringRole: z.enum(hiringRoles, { error: "Choose the closest match" }),
});
export type ProfileSettingsInput = z.input<typeof profileSettingsSchema>;
