"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * Read a query parameter without useSearchParams(), so the page keeps a fully
 * static shell under Cache Components. Returns null during prerender/hydration.
 */
export function useSearchParam(name: string): string | null {
  return useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get(name),
    () => null,
  );
}

/** Read a query parameter at event time (for form submissions). */
export function readSearchParam(name: string): string | null {
  return typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(name);
}
