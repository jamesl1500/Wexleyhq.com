"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { search, type SearchResults } from "@/app/dashboard/actions/search";
import { cx } from "@/components/marketing/ui";

export type PaletteCommand = { id: string; label: string; href: string; hint?: string; keys?: string };

type Item = { id: string; label: string; detail?: string | null; href: string; group: string; keys?: string };

/** Single-letter "go to" shortcuts, pressed after "g" (g then j = Jobs). */
function goKeys(commands: PaletteCommand[]) {
  return new Map(commands.filter((c) => c.keys?.startsWith("g ")).map((c) => [c.keys!.slice(2), c.href]));
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/**
 * ⌘K / Ctrl+K command palette: jump to pages, run common actions and search
 * candidates and jobs. "/" also opens it, and "g" then a letter jumps to a page.
 */
export function CommandPalette({ commands, canSearch }: { commands: PaletteCommand[]; canSearch: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults>({ candidates: [], jobs: [] });
  const [active, setActive] = useState(0);
  const [searching, startSearch] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const lastSearch = useRef(0);
  const goPending = useRef<number | null>(null);
  const shortcuts = useMemo(() => goKeys(commands), [commands]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults({ candidates: [], jobs: [] });
    setActive(0);
  }, []);

  // Global shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      if (open || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        setOpen(true);
      } else if (goPending.current !== null && shortcuts.has(e.key)) {
        e.preventDefault();
        window.clearTimeout(goPending.current);
        goPending.current = null;
        router.push(shortcuts.get(e.key)!);
      } else if (e.key === "g") {
        goPending.current = window.setTimeout(() => (goPending.current = null), 1000);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("wexley:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wexley:open-palette", onOpen);
    };
  }, [open, router, shortcuts]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Debounced search; only the latest request may update the results.
  useEffect(() => {
    if (!canSearch || query.trim().length < 2) return;
    const id = ++lastSearch.current;
    const timer = window.setTimeout(() => {
      startSearch(async () => {
        const res = await search(query);
        if (id === lastSearch.current) setResults(res);
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, canSearch]);

  const q = query.trim().toLowerCase();
  const items: Item[] = useMemo(() => {
    const matched = commands
      .filter((c) => !q || c.label.toLowerCase().includes(q))
      .map((c) => ({ id: `cmd-${c.id}`, label: c.label, detail: c.hint, href: c.href, group: "Go to", keys: c.keys }));
    if (q.length < 2) return matched;
    return [
      ...results.candidates.map((c) => ({
        id: `cand-${c.id}`,
        label: c.name,
        detail: [c.email, c.job].filter(Boolean).join(" · "),
        href: `/dashboard/applications/${c.id}`,
        group: "Candidates",
      })),
      ...results.jobs.map((j) => ({
        id: `job-${j.id}`,
        label: j.title,
        detail: [j.department, j.status].filter(Boolean).join(" · "),
        href: `/dashboard/jobs/${j.id}`,
        group: "Jobs",
      })),
      ...matched,
    ];
  }, [commands, q, results]);

  const activeIndex = Math.min(active, Math.max(0, items.length - 1));

  const go = (item: Item | undefined) => {
    if (!item) return;
    close();
    router.push(item.href);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" role="presentation">
      <div className="absolute inset-0 animate-fade-in bg-stone-950/30 backdrop-blur-[2px]" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative w-full max-w-xl animate-scale-in overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-stone-200"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (items.length ? (Math.min(i, items.length - 1) + 1) % items.length : 0));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (items.length ? (Math.min(i, items.length - 1) - 1 + items.length) % items.length : 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(items[activeIndex]);
          }
        }}
      >
        <div className="flex items-center gap-3 border-b border-stone-100 px-4">
          <svg viewBox="0 0 20 20" fill="none" className="size-5 shrink-0 text-stone-400" aria-hidden="true">
            <circle cx="9" cy="9" r="5.75" stroke="currentColor" strokeWidth="1.5" />
            <path d="m13.5 13.5 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={items[activeIndex] ? `${listId}-${items[activeIndex].id}` : undefined}
            aria-autocomplete="list"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              if (e.target.value.trim().length < 2) setResults({ candidates: [], jobs: [] });
            }}
            maxLength={100}
            placeholder={canSearch ? "Search candidates and jobs, or jump to…" : "Jump to…"}
            className="h-14 min-w-0 flex-1 bg-transparent text-[0.9375rem] text-stone-900 outline-none placeholder:text-stone-400"
          />
          {searching && <span className="size-4 animate-spin rounded-full border-2 border-stone-200 border-t-brand-600" aria-hidden="true" />}
          <kbd className="hidden rounded border border-stone-200 px-1.5 py-0.5 text-[0.6875rem] text-stone-500 sm:block">Esc</kbd>
        </div>

        <ul id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
          {items.map((item, i) => {
            const header = item.group !== items[i - 1]?.group ? item.group : null;
            return (
              <li key={item.id} role="presentation">
                {header && <p className="px-3 pt-2 pb-1 text-xs font-medium text-stone-400">{header}</p>}
                <div
                  id={`${listId}-${item.id}`}
                  role="option"
                  aria-selected={i === activeIndex}
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(item)}
                  className={cx(
                    "flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                    i === activeIndex ? "bg-brand-50 text-brand-900" : "text-stone-700",
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.label}</span>
                    {item.detail && <span className="block truncate text-xs text-stone-500">{item.detail}</span>}
                  </span>
                  {item.keys && (
                    <span className="hidden shrink-0 gap-1 sm:flex" aria-hidden="true">
                      {item.keys.split(" ").map((k) => (
                        <kbd key={k} className="rounded border border-stone-200 bg-white px-1.5 text-[0.6875rem] text-stone-500">
                          {k}
                        </kbd>
                      ))}
                    </span>
                  )}
                  {i === activeIndex && (
                    <span className="shrink-0 text-xs text-brand-600" aria-hidden="true">
                      ↵
                    </span>
                  )}
                </div>
              </li>
            );
          })}
          {items.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-stone-500">
              {searching ? "Searching…" : `Nothing matches “${query.trim()}”.`}
            </li>
          )}
        </ul>
        <div className="flex items-center justify-between gap-3 border-t border-stone-100 bg-stone-50/70 px-4 py-2 text-xs text-stone-500">
          <span>
            <kbd className="font-sans">↑↓</kbd> to move · <kbd className="font-sans">↵</kbd> to open
          </span>
          <span>
            <kbd className="font-sans">g</kbd> then a letter jumps anywhere
          </span>
        </div>
      </div>
    </div>
  );
}

/** Opens the palette from a button (the sidebar's search field). */
export function PaletteButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("wexley:open-palette"))}
      className={cx(
        "flex w-full items-center gap-2 rounded-lg bg-stone-50 px-2.5 py-2 text-sm text-stone-500 ring-1 ring-stone-200 transition hover:bg-white hover:text-stone-700 hover:ring-stone-300",
        className,
      )}
    >
      <svg viewBox="0 0 20 20" fill="none" className="size-4 shrink-0" aria-hidden="true">
        <circle cx="9" cy="9" r="5.75" stroke="currentColor" strokeWidth="1.5" />
        <path d="m13.5 13.5 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="flex-1 text-left">Search…</span>
      <kbd className="rounded border border-stone-200 bg-white px-1.5 text-[0.6875rem]">⌘K</kbd>
    </button>
  );
}
