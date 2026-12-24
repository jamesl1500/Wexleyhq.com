// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { captureSource, normalizeSource, readSource, sourceLabel } from "./source";

const visit = (url: string) => window.history.replaceState(null, "", url);

describe("application source", () => {
  beforeEach(() => {
    sessionStorage.clear();
    visit("/");
  });

  it("normalizes what's in the link", () => {
    expect(normalizeSource(" LinkedIn Ads! ")).toBe("linkedin_ads");
    expect(normalizeSource("<>")).toBeNull();
    expect(normalizeSource(null)).toBeNull();
    expect(normalizeSource("x".repeat(90))).toHaveLength(40);
  });

  it("survives moving to another page, per company", () => {
    visit("/jobs/acme?source=LinkedIn");
    captureSource("acme");
    visit("/jobs/acme/engineer");
    captureSource("acme");
    expect(readSource("acme")).toBe("linkedin");
    expect(readSource("globex")).toBeUndefined();
  });

  it("falls back to utm_source", () => {
    visit("/jobs/acme?utm_source=newsletter&source=");
    captureSource("acme");
    expect(readSource("acme")).toBe("newsletter");
  });

  it("labels sources for staff", () => {
    expect(sourceLabel("linkedin")).toBe("LinkedIn");
    expect(sourceLabel("spring_fair")).toBe("Spring fair");
    expect(sourceLabel("constructor")).toBe("Constructor");
  });
});
