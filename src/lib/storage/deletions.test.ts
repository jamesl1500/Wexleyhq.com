import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), remove: vi.fn(), queue: [] as { id: number; bucket: string; path: string }[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc: h.rpc, storage: { from: h.from } }) }));

const { drainFileDeletions } = await import("./deletions");

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  h.queue = [];
  h.remove.mockReset().mockResolvedValue({ error: null });
  h.from.mockReset().mockImplementation((bucket: string) => ({ remove: (paths: string[]) => h.remove(bucket, paths) }));
  h.rpc.mockReset().mockImplementation(async (fn: string, args: { p_limit: number; p_ids: number[] }) => {
    if (fn === "pending_file_deletions") return { data: h.queue.slice(0, args.p_limit), error: null };
    h.queue = h.queue.filter((f) => !args.p_ids.includes(f.id));
    return { data: null, error: null };
  });
});

const files = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, bucket: "resumes", path: `org/${i}.pdf` }));

describe("drainFileDeletions", () => {
  it("empties the queue in batches", async () => {
    h.queue = files(450);
    expect(await drainFileDeletions()).toEqual({ removed: 450, failed: 0 });
    expect(h.queue).toEqual([]);
    expect(h.remove).toHaveBeenCalledTimes(3);
  });

  it("keeps what failed for the next run, and finishes the other buckets", async () => {
    h.queue = [...files(2), { id: 9, bucket: "org-branding", path: "org/logo.png" }];
    h.remove.mockImplementation(async (bucket: string) => ({ error: bucket === "resumes" ? { message: "down" } : null }));
    expect(await drainFileDeletions()).toEqual({ removed: 1, failed: 2 });
    expect(h.queue.map((f) => f.id)).toEqual([1, 2]);
  });

  it("never throws", async () => {
    h.rpc.mockResolvedValue({ data: null, error: new Error("db down") });
    expect(await drainFileDeletions()).toEqual({ removed: 0, failed: 0 });
  });
});
