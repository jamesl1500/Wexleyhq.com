import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type CookieAdapter = {
  getAll(): { name: string; value: string }[];
  setAll(cookies: { name: string; value: string; options?: object }[], headers?: Record<string, string>): void;
};

const session = { signedIn: false, refresh: null as null | { name: string; value: string } };

vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, { cookies }: { cookies: CookieAdapter }) => ({
    auth: {
      async getClaims() {
        // Simulate @supabase/ssr refreshing an expired token during getClaims().
        if (session.refresh) cookies.setAll([{ name: session.refresh.name, value: session.refresh.value, options: {} }]);
        return { data: session.signedIn ? { claims: { sub: "user-1" } } : null };
      },
    },
  }),
}));

const { proxy, config } = await import("./proxy");

function visit(path: string) {
  return proxy(new NextRequest(`https://wexleyhq.com${path}`));
}

const location = (res: Response) => res.headers.get("location");

beforeEach(() => {
  session.signedIn = false;
  session.refresh = null;
});

describe("signed out", () => {
  it.each([
    ["/dashboard", "/login?next=%2Fdashboard"],
    ["/dashboard/jobs?tab=open", "/login?next=%2Fdashboard%2Fjobs%3Ftab%3Dopen"],
    ["/onboarding", "/login?next=%2Fonboarding"],
    ["/onboarding/team", "/login?next=%2Fonboarding%2Fteam"],
  ])("%s redirects to sign in", async (path, expected) => {
    const res = await visit(path);
    expect(res.status).toBe(307);
    expect(location(res)).toBe(`https://wexleyhq.com${expected}`);
  });

  it.each(["/", "/pricing", "/login", "/signup", "/jobs/acme", "/invite/abc", "/dashboards-guide", "/reset-password"])(
    "%s stays public",
    async (path) => {
      expect(location(await visit(path))).toBeNull();
    },
  );
});

describe("signed in", () => {
  beforeEach(() => {
    session.signedIn = true;
  });

  it.each(["/dashboard", "/onboarding/workspace", "/invite/abc", "/reset-password", "/pricing"])(
    "%s is reachable",
    async (path) => {
      expect(location(await visit(path))).toBeNull();
    },
  );

  it.each(["/login", "/signup", "/forgot-password"])("%s bounces to the dashboard", async (path) => {
    expect(location(await visit(path))).toBe("https://wexleyhq.com/dashboard");
  });

  it("honours a safe next, keeping its query string", async () => {
    expect(location(await visit("/login?next=%2Fdashboard%2Fjobs%3Ftab%3Dopen"))).toBe(
      "https://wexleyhq.com/dashboard/jobs?tab=open",
    );
    expect(location(await visit("/signup?next=%2Finvite%2Fabc"))).toBe("https://wexleyhq.com/invite/abc");
  });

  it.each(["https%3A%2F%2Fevil.com", "%2F%2Fevil.com", "%2F%5Cevil.com", "%2Flogin"])(
    "ignores an unsafe next=%s",
    async (next) => {
      expect(location(await visit(`/login?next=${next}`))).toBe("https://wexleyhq.com/dashboard");
    },
  );
});

describe("session refresh", () => {
  it("passes refreshed cookies through on a normal response", async () => {
    session.signedIn = true;
    session.refresh = { name: "sb-test-auth-token", value: "fresh" };
    const res = await visit("/dashboard");
    expect(res.cookies.get("sb-test-auth-token")?.value).toBe("fresh");
  });

  it("keeps refreshed cookies on redirects", async () => {
    session.signedIn = true;
    session.refresh = { name: "sb-test-auth-token", value: "fresh" };
    const res = await visit("/login");
    expect(location(res)).toBe("https://wexleyhq.com/dashboard");
    expect(res.cookies.get("sb-test-auth-token")?.value).toBe("fresh");
  });
});

describe("matcher", () => {
  const pattern = new RegExp(`^${config.matcher[0]}$`);

  it.each(["/dashboard", "/login", "/onboarding/team", "/jobs/acme", "/api/other"])("runs on %s", (path) => {
    expect(pattern.test(path)).toBe(true);
  });

  it.each([
    "/_next/static/chunk.js",
    "/api/apply",
    "/api/leads",
    "/api/stripe/webhook",
    "/robots.txt",
    "/sitemap.xml",
    "/opengraph-image",
    "/logo.svg",
    "/photo.webp",
  ])("skips %s", (path) => {
    expect(pattern.test(path)).toBe(false);
  });
});

describe("candidate portal", () => {
  it.each([
    ["/candidate", "/candidate/sign-in?next=%2Fcandidate"],
    ["/candidate/applications/abc", "/candidate/sign-in?next=%2Fcandidate%2Fapplications%2Fabc"],
  ])("signed out, %s goes to the portal sign-in", async (path, expected) => {
    const res = await visit(path);
    expect(res.status).toBe(307);
    expect(location(res)).toBe(`https://wexleyhq.com${expected}`);
  });

  it("lets signed-out visitors see the portal sign-in page", async () => {
    const res = await visit("/candidate/sign-in?next=%2Fcandidate%2Fapplications%2Fabc");
    expect(location(res)).toBeNull();
  });

  it("sends signed-in visitors from the sign-in page into the portal, never outside it", async () => {
    session.signedIn = true;
    expect(location(await visit("/candidate/sign-in?next=%2Fcandidate%2Fapplications%2Fabc"))).toBe(
      "https://wexleyhq.com/candidate/applications/abc",
    );
    expect(location(await visit("/candidate/sign-in?next=%2Fdashboard"))).toBe("https://wexleyhq.com/candidate");
    expect(location(await visit("/candidate/sign-in?next=https%3A%2F%2Fevil.com"))).toBe("https://wexleyhq.com/candidate");
  });

  it("lets signed-in users into the portal", async () => {
    session.signedIn = true;
    expect(location(await visit("/candidate"))).toBeNull();
  });

  it("doesn't treat look-alike paths as the portal", async () => {
    expect(location(await visit("/candidates-guide"))).toBeNull();
  });
});
