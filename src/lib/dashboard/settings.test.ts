import { describe, expect, it, vi } from "vitest";
import { DEFAULT_REJECTION_MESSAGE } from "./rejection";
import { accentHex, profileSettingsSchema, readBranding, readImagePath, readWorkspaceSettings, workspaceSettingsSchema } from "./settings";

const NO_IMAGES = { logoPath: null, coverPath: null, logoUrl: null, coverUrl: null };
const ORG = "6f1d2c3b-4a5e-4f60-8a71-9b8c7d6e5f40";
const OTHER_ORG = "11111111-2222-4333-8444-555555555555";
const FILE = "0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a";

describe("readBranding", () => {
  it("falls back to safe defaults for missing or hostile values", () => {
    expect(readBranding(null)).toEqual({ accent: "indigo", intro: "", website: null, ...NO_IMAGES });
    expect(
      readBranding({ accent: "url(evil)", intro: 42, website: "javascript:alert(1)", logo_path: "../../etc/passwd", cover_path: 7 }),
    ).toEqual({ accent: "indigo", intro: "", website: null, ...NO_IMAGES });
  });

  it("keeps valid values", () => {
    expect(readBranding({ accent: "teal", intro: "Hi", website: "https://acme.com" })).toEqual({
      accent: "teal",
      intro: "Hi",
      website: "https://acme.com/",
      ...NO_IMAGES,
    });
  });

  it("builds public URLs for this workspace's own images only", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proj.supabase.co/");
    const logo = `${ORG}/logo-${FILE}.png`;
    const cover = `${ORG}/cover-${FILE}.webp`;
    const b = readBranding({ logo_path: logo, cover_path: cover }, ORG);
    expect(b.logoUrl).toBe(`https://proj.supabase.co/storage/v1/object/public/org-branding/${logo}`);
    expect(b.coverPath).toBe(cover);
    // Another workspace's file, a cover used as the logo, or an unexpected extension: ignored.
    expect(readBranding({ logo_path: `${OTHER_ORG}/logo-${FILE}.png` }, ORG).logoUrl).toBeNull();
    expect(readBranding({ logo_path: cover }, ORG).logoUrl).toBeNull();
    expect(readImagePath(`${ORG}/logo-${FILE}.svg`, "logo")).toBeNull();
    expect(readImagePath(`${ORG}/logo-${FILE}.png?x=1`, "logo")).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("readWorkspaceSettings", () => {
  it("shows salaries and uses 45 minutes by default", () => {
    const defaults = { showSalary: true, showResponseRecord: false, defaultInterviewMinutes: 45, rejectionMessage: DEFAULT_REJECTION_MESSAGE };
    expect(readWorkspaceSettings(undefined)).toEqual(defaults);
    expect(readWorkspaceSettings({ default_interview_minutes: 17, rejection_message: "   " })).toEqual(defaults);
  });

  it("reads stored settings", () => {
    expect(readWorkspaceSettings({ show_salary: false, show_response_record: true, default_interview_minutes: 60, rejection_message: " Thanks, {first_name}. " })).toEqual({
      showSalary: false,
      showResponseRecord: true,
      defaultInterviewMinutes: 60,
      rejectionMessage: "Thanks, {first_name}.",
    });
  });
});

it("accentHex returns a colour for any input", () => {
  expect(accentHex("teal")).toMatch(/^#[0-9a-f]{6}$/i);
  expect(accentHex("nope")).toBe(accentHex("indigo"));
});

describe("schemas", () => {
  const valid = { name: "Acme", website: "", intro: "", accent: "blue", showSalary: true, defaultInterviewMinutes: "30" };

  it("normalises workspace settings", () => {
    expect(workspaceSettingsSchema.parse(valid)).toMatchObject({ website: null, defaultInterviewMinutes: 30 });
  });

  it("rejects overlong intros and blank names", () => {
    const res = workspaceSettingsSchema.safeParse({ ...valid, name: " ", intro: "x".repeat(601) });
    expect(res.success).toBe(false);
    expect(res.error?.issues.map((i) => i.path[0]).sort()).toEqual(["intro", "name"]);
  });

  it("requires a known hiring role", () => {
    expect(profileSettingsSchema.safeParse({ fullName: "Ada", hiringRole: "wizard" }).success).toBe(false);
  });
});
