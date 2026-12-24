import { vi } from "vitest";
import { createQueryMock, RedirectError } from "./mocks";

/**
 * Shared state for dashboard tests. Mock the module edges (session, cookies,
 * Supabase, Next navigation) and let the real context, permission and action
 * code run on top.
 */
export type Role = "owner" | "admin" | "recruiter" | "hiring_manager" | "interviewer";

export const ORG_A = "0b6b8a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
export const ORG_B = "1c7c9b5f-2d3e-4f60-9bac-1d2e3f4a5b6c";
export const USER = "2d8dac60-3e4f-4071-8cbd-2e3f4a5b6c7d";
export const OTHER = "3e9ebd71-4f50-4182-9dce-3f4a5b6c7d8e";
export const JOB = "4fafce82-5061-4293-8edf-4a5b6c7d8e9f";
export const APP = "50b0df93-6172-43a4-9ef0-5b6c7d8e9fa0";
export const STAGE = "61c1e0a4-7283-44b5-8f01-6c7d8e9fa0b1";

export class NotFoundError extends Error {
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

export const state = {
  user: { id: USER, email: "ada@example.com", fullName: "Ada Lovelace", hiringRole: null, isCandidate: false } as {
    id: string;
    email: string;
    fullName: string | null;
    hiringRole: string | null;
    isCandidate: boolean;
  } | null,
  memberships: [] as { orgId: string; orgName: string; orgSlug: string; role: Role }[],
  cookies: new Map<string, string>(),
  setCookie: vi.fn(),
  deleteCookie: vi.fn(),
  updateUser: vi.fn(),
  headers: new Headers({ origin: "https://app.test" }),
  db: createQueryMock(),
  rpc: vi.fn(),
  storage: { createSignedUrl: vi.fn() },
  refresh: vi.fn(),
};

export function asRole(role: Role, extra: typeof state.memberships = []) {
  state.memberships = [{ orgId: ORG_A, orgName: "Harbor", orgSlug: "harbor", role }, ...extra];
}

export function resetState() {
  state.user = { id: USER, email: "ada@example.com", fullName: "Ada Lovelace", hiringRole: null, isCandidate: false };
  asRole("recruiter");
  state.cookies = new Map();
  state.setCookie.mockReset();
  state.deleteCookie.mockReset();
  state.updateUser.mockReset().mockResolvedValue({ data: {}, error: null });
  state.headers = new Headers({ origin: "https://app.test" });
  state.db = createQueryMock();
  state.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  state.storage.createSignedUrl.mockReset();
  state.refresh.mockReset();
}

/** vi.mock factories; call from each test file (vi.mock is hoisted per file). */
export const mocks = {
  session: () => ({
    requireUser: async (returnTo: string) => {
      if (!state.user) throw new RedirectError(`/login?next=${encodeURIComponent(returnTo)}`);
      return state.user;
    },
    getCurrentUser: async () => state.user,
    getMemberships: async () => (state.user ? state.memberships : []),
  }),
  headers: () => ({
    cookies: async () => ({
      get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)! } : undefined),
      set: state.setCookie,
      delete: state.deleteCookie,
    }),
    headers: async () => state.headers,
  }),
  navigation: () => ({
    redirect: (url: string) => {
      throw new RedirectError(url);
    },
    notFound: () => {
      throw new NotFoundError();
    },
  }),
  cache: () => ({ refresh: state.refresh }),
  supabase: () => ({
    createClient: async () => ({
      from: (table: string) => state.db.from(table),
      rpc: (...args: unknown[]) => state.rpc(...args),
      storage: { from: () => state.storage },
      auth: { updateUser: (...args: unknown[]) => state.updateUser(...args) },
    }),
  }),
};
