"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, type ReactNode } from "react";

import { TURNSTILE_HEADER } from "@/lib/security/turnstile-shared";

export { TURNSTILE_HEADER };

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** How long a request waits for the widget before going ahead without a token (the server then refuses it). */
const WAIT_MS = 15_000;

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Cloudflare Turnstile for a public form. Render `widget` somewhere in the
 * form (it stays invisible unless Cloudflare needs the visitor to click), then
 * `await getToken()` right before each protected request. Tokens are single
 * use, so each call takes the current one and starts solving the next.
 * Without NEXT_PUBLIC_TURNSTILE_SITE_KEY nothing renders and getToken() gives null.
 */
export function useTurnstile(action: string): { widget: ReactNode; getToken: () => Promise<string | null> } {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiters = useRef<((t: string | null) => void)[]>([]);

  const settle = useCallback((value: string | null) => {
    const pending = waiters.current;
    waiters.current = [];
    for (const resolve of pending) resolve(value);
  }, []);

  const mount = useCallback(() => {
    if (!SITE_KEY || !window.turnstile || !container.current || widgetId.current) return;
    widgetId.current = window.turnstile.render(container.current, {
      sitekey: SITE_KEY,
      action,
      appearance: "interaction-only",
      "refresh-expired": "auto",
      callback: (t: string) => {
        if (waiters.current.length) settle(t);
        else token.current = t;
      },
      "expired-callback": () => {
        token.current = null;
      },
      "error-callback": () => {
        token.current = null;
        settle(null);
      },
    });
  }, [action, settle]);

  useEffect(() => {
    mount();
    return () => {
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current);
      widgetId.current = null;
      settle(null);
    };
  }, [mount, settle]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!SITE_KEY) return null;
    const ready = token.current;
    const next = ready
      ? Promise.resolve(ready)
      : new Promise<string | null>((resolve) => {
          waiters.current.push(resolve);
          setTimeout(() => resolve(null), WAIT_MS);
        });
    const value = await next;
    token.current = null;
    // Start solving a fresh token for the next request.
    if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current);
    return value;
  }, []);

  const widget = SITE_KEY ? (
    <>
      <Script src={SCRIPT_SRC} strategy="afterInteractive" onReady={mount} />
      <div ref={container} className="empty:hidden" />
    </>
  ) : null;

  return { widget, getToken };
}

/** Headers for a protected request: the token when there is one. */
export function turnstileHeaders(token: string | null): Record<string, string> {
  return token ? { [TURNSTILE_HEADER]: token } : {};
}
