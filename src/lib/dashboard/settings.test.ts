import { describe, expect, it } from "vitest";
import { accentHex, profileSettingsSchema, readBranding, readWorkspaceSettings, workspaceSettingsSchema } from "./settings";

describe("readBranding", () => {
  it("falls back to safe defaults for missing or hostile values", () => {
    expect(readBranding(null)).toEqual({ accent: "indigo", intro: "", website: null });
    expect(readBranding({ accent: "url(evil)", intro: 42, website: "javascript:alert(1)" })).toEqual({
      accent: "indigo",
      intro: "",
      website: null,
    });
  });

  it("keeps valid values", () => {
    expect(readBranding({ accent: "teal", intro: "Hi", website: "https://acme.com" })).toEqual({
      accent: "teal",
      intro: "Hi",
      website: "https://acme.com/",
    });
  });
});

describe("readWorkspaceSettings", () => {
  it("shows salaries and uses 45 minutes by default", () => {
    expect(readWorkspaceSettings(undefined)).toEqual({ showSalary: true, defaultInterviewMinutes: 45 });
    expect(readWorkspaceSettings({ default_interview_minutes: 17 })).toEqual({ showSalary: true, defaultInterviewMinutes: 45 });
  });

  it("reads stored settings", () => {
    expect(readWorkspaceSettings({ show_salary: false, default_interview_minutes: 60 })).toEqual({
      showSalary: false,
      defaultInterviewMinutes: 60,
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
