// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const url = (path: string) => new URL(path, "https://www.wexleyhq.com");
const flag = () => (window as unknown as Record<string, boolean>)["ga-disable-G-TEST"];
const events = () =>
  (window.dataLayer ?? []).map((a) => Array.from(a as ArrayLike<unknown>)).filter((a) => a[0] === "event");

async function load(id = "G-TEST") {
  vi.stubEnv("NEXT_PUBLIC_GA_ID", id);
  vi.resetModules();
  return import("./analytics");
}

const pushState = window.history.pushState;
const replaceState = window.history.replaceState;

beforeEach(() => {
  delete window.dataLayer;
  delete window.gtag;
  document.head.innerHTML = "";
  replaceState.call(window.history, null, "", "/");
});
afterEach(() => {
  window.history.pushState = pushState;
  window.history.replaceState = replaceState;
  vi.unstubAllEnvs();
});

describe("which addresses are tracked", () => {
  it("allows the website, careers pages and conversion screens", async () => {
    const { isTrackedPath } = await load();
    for (const path of ["/", "/pricing", "/guides/a-guide", "/jobs/acme/engineer", "/signup", "/onboarding/team", "/dashboard/settings/billing", "/dashboard/jobs/new"]) {
      expect(isTrackedPath(path), path).toBe(true);
    }
  });

  it("leaves out pages that show candidate or account data", async () => {
    const { isTrackedPath } = await load();
    for (const path of ["/dashboard", "/dashboard/candidates", "/dashboard/applications/x", "/candidate", "/candidate/applications/x", "/invite/abc", "/reset-password", "/account/delete"]) {
      expect(isTrackedPath(path), path).toBe(false);
    }
  });

  it("treats emails, searches and tokens in the address as sensitive", async () => {
    const { isSensitiveUrl } = await load();
    for (const path of ["/signup?email=a@b.com", "/dashboard/candidates?q=Sam", "/invite/abc", "/auth/confirm?token_hash=x", "/signup?next=%2Finvite%2Fabc"]) {
      expect(isSensitiveUrl(url(path)), path).toBe(true);
    }
    for (const path of ["/?utm_source=x", "/signup?plan=growth", "/login?next=%2Fdashboard", "/dashboard/settings/billing?checkout=success"]) {
      expect(isSensitiveUrl(url(path)), path).toBe(false);
    }
  });
});

describe("tracking", () => {
  it("does nothing without a measurement ID", async () => {
    const { startAnalytics, track } = await load("");
    startAnalytics();
    track("sign_up");
    expect(window.dataLayer).toBeUndefined();
    expect(document.head.querySelector("script")).toBeNull();
  });

  it("loads the tag once and records events", async () => {
    const { startAnalytics, track } = await load();
    startAnalytics();
    track("sign_up", { plan: "growth" });
    expect(document.head.querySelectorAll("script")).toHaveLength(1);
    expect(events()).toEqual([["event", "sign_up", { page_location: window.location.href, plan: "growth" }]]);
  });

  it("switches off on an untracked page and back on afterwards", async () => {
    const { startAnalytics, track } = await load();
    startAnalytics();
    window.history.pushState(null, "", "/dashboard/candidates");
    expect(flag()).toBe(true);
    track("sign_up");
    expect(events()).toEqual([]);
    window.history.pushState(null, "", "/pricing");
    expect(flag()).toBe(false);
  });

  it("stays off for the rest of the visit after a sensitive address", async () => {
    const { startAnalytics } = await load();
    startAnalytics();
    window.history.pushState(null, "", "/dashboard/candidates?q=Sam");
    window.history.pushState(null, "", "/pricing");
    expect(flag()).toBe(true);
  });

  it("doesn't load the tag on a sensitive landing page", async () => {
    replaceState.call(window.history, null, "", "/invite/abc");
    const { startAnalytics } = await load();
    startAnalytics();
    expect(document.head.querySelector("script")).toBeNull();
  });
});
