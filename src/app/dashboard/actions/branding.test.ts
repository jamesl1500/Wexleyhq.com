import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryMock } from "../../../../test/mocks";
import { ORG_A, asRole, mocks, resetState, state } from "../../../../test/dashboard";

vi.mock("@/lib/auth/session", () => mocks.session());
vi.mock("next/headers", () => mocks.headers());
vi.mock("next/navigation", () => mocks.navigation());
vi.mock("next/cache", () => mocks.cache());
vi.mock("@/lib/supabase/server", () => mocks.supabase());

const storage = vi.hoisted(() => ({
  createSignedUploadUrl: vi.fn(),
  download: vi.fn(),
  remove: vi.fn(),
  bucket: "",
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: {
      from: (bucket: string) => {
        storage.bucket = bucket;
        return storage;
      },
    },
  }),
}));

const { removeBrandingImage, saveBrandingImage, startBrandingUpload } = await import("./branding");

const FILE = "0b6f1a2c-3d4e-4f50-8a61-7b8c9d0e1f2a";
const OLD = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const blob = (bytes: Uint8Array) => ({ arrayBuffer: async () => bytes.buffer.slice(0) });

beforeEach(() => {
  resetState();
  asRole("admin");
  storage.createSignedUploadUrl.mockReset().mockResolvedValue({ data: { token: "tok" }, error: null });
  storage.download.mockReset().mockResolvedValue({ data: blob(PNG), error: null });
  storage.remove.mockReset().mockResolvedValue({ data: [], error: null });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proj.supabase.co");
});

describe("startBrandingUpload", () => {
  it("hands out a one-time upload URL inside the workspace's folder", async () => {
    const res = await startBrandingUpload({ kind: "logo", mimeType: "image/png", size: 50_000 });
    expect(res.token).toBe("tok");
    expect(res.path).toMatch(new RegExp(`^${ORG_A}/logo-[0-9a-f-]{36}\\.png$`));
    expect(storage.bucket).toBe("org-branding");
    expect(storage.createSignedUploadUrl).toHaveBeenCalledWith(res.path);
  });

  it("refuses SVGs and files over the limit", async () => {
    expect((await startBrandingUpload({ kind: "logo", mimeType: "image/svg+xml", size: 10 })).error).toMatch(/PNG, JPG or WebP/);
    expect((await startBrandingUpload({ kind: "logo", mimeType: "image/png", size: 3 * 1024 * 1024 })).error).toMatch(/2 MB/);
    expect((await startBrandingUpload({ kind: "cover", mimeType: "image/jpeg", size: 3 * 1024 * 1024 })).error).toBeUndefined();
    expect(storage.createSignedUploadUrl).toHaveBeenCalledTimes(1);
  });

  it("is for admins only", async () => {
    asRole("recruiter");
    expect(await startBrandingUpload({ kind: "logo", mimeType: "image/png", size: 10 })).toEqual({ error: "You don't have permission to do that." });
    expect(storage.createSignedUploadUrl).not.toHaveBeenCalled();
  });
});

describe("saveBrandingImage", () => {
  const path = `${ORG_A}/logo-${FILE}.png`;
  const old = `${ORG_A}/logo-${OLD}.png`;

  it("records the image, keeps the rest of the branding and deletes the one it replaces", async () => {
    state.db = createQueryMock({
      organizations: [
        { data: { branding: { accent: "teal", intro: "Hi", logo_path: old } } },
        { data: [{ branding: { accent: "teal", intro: "Hi", logo_path: path } }] },
      ],
    });
    const res = await saveBrandingImage({ kind: "logo", path });
    expect(res).toEqual({ url: `https://proj.supabase.co/storage/v1/object/public/org-branding/${path}` });
    expect(state.db.calls[1].ops[0]).toEqual(["update", [{ branding: { accent: "teal", intro: "Hi", logo_path: path } }]]);
    expect(storage.remove).toHaveBeenCalledWith([old]);
    expect(state.refresh).toHaveBeenCalled();
  });

  it("won't use another workspace's file, or a cover as a logo", async () => {
    expect((await saveBrandingImage({ kind: "logo", path: `11111111-2222-4333-8444-555555555555/logo-${FILE}.png` })).error).toMatch(/doesn't belong/);
    expect((await saveBrandingImage({ kind: "logo", path: `${ORG_A}/cover-${FILE}.png` })).error).toMatch(/doesn't belong/);
    expect(storage.download).not.toHaveBeenCalled();
  });

  it("deletes an upload that isn't really an image", async () => {
    storage.download.mockResolvedValue({ data: blob(new TextEncoder().encode("<html><script>")), error: null });
    expect((await saveBrandingImage({ kind: "logo", path })).error).toMatch(/isn't a PNG/);
    expect(storage.remove).toHaveBeenCalledWith([path]);
    expect(state.db.calls).toHaveLength(0);
  });

  it("deletes an upload over the size limit", async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(PNG);
    storage.download.mockResolvedValue({ data: blob(big), error: null });
    expect((await saveBrandingImage({ kind: "logo", path })).error).toMatch(/too large/);
    expect(storage.remove).toHaveBeenCalledWith([path]);
  });

  it("is for admins only", async () => {
    asRole("hiring_manager");
    expect((await saveBrandingImage({ kind: "logo", path })).error).toMatch(/permission/);
  });
});

describe("removeBrandingImage", () => {
  it("clears the image and deletes the file", async () => {
    const cover = `${ORG_A}/cover-${FILE}.jpg`;
    state.db = createQueryMock({
      organizations: [{ data: { branding: { accent: "teal", cover_path: cover } } }, { data: [{ id: ORG_A }] }],
    });
    expect(await removeBrandingImage("cover")).toEqual({ url: null });
    expect(state.db.calls[1].ops[0]).toEqual(["update", [{ branding: { accent: "teal", cover_path: null } }]]);
    expect(storage.remove).toHaveBeenCalledWith([cover]);
  });
});
