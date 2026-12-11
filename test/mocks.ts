import { vi } from "vitest";

/** What next/navigation's redirect() throws, so tests can assert the destination. */
export class RedirectError extends Error {
  constructor(public readonly url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}

export const redirectMock = vi.fn((url: string): never => {
  throw new RedirectError(url);
});

/** Run a server action and return where it redirected to (or throw if it didn't). */
export async function redirectOf(promise: Promise<unknown>): Promise<string> {
  try {
    const value = await promise;
    throw new Error(`Expected a redirect, got ${JSON.stringify(value)}`);
  } catch (err) {
    if (err instanceof RedirectError) return err.url;
    throw err;
  }
}

type Result = { data?: unknown; error?: unknown };

/**
 * A minimal stand-in for the PostgREST query builder: every filter method is
 * chainable and recorded, and awaiting the chain resolves to the queued result
 * for that table.
 */
export function createQueryMock(results: Record<string, Result | Result[]> = {}) {
  const calls: { table: string; ops: [string, unknown[]][] }[] = [];
  const queues = new Map(Object.entries(results).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));

  function from(table: string) {
    const entry = { table, ops: [] as [string, unknown[]][] };
    calls.push(entry);
    const resolve = () => {
      const queue = queues.get(table) ?? [];
      const next = queue.length > 1 ? queue.shift()! : (queue[0] ?? { data: null, error: null });
      return { data: null, error: null, ...next };
    };
    const builder: Record<string, unknown> = {};
    for (const op of ["select", "insert", "update", "delete", "upsert", "eq", "neq", "is", "in", "or", "not", "gt", "gte", "lt", "lte", "contains", "ilike", "order", "limit", "range"]) {
      builder[op] = (...args: unknown[]) => {
        entry.ops.push([op, args]);
        return builder;
      };
    }
    builder.maybeSingle = () => {
      entry.ops.push(["maybeSingle", []]);
      return Promise.resolve(resolve());
    };
    builder.single = builder.maybeSingle;
    builder.then = (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      Promise.resolve(resolve()).then(onFulfilled, onRejected);
    return builder;
  }

  return { from: vi.fn(from), calls };
}

export function headersMock(values: Record<string, string> = {}) {
  return new Headers(values);
}
