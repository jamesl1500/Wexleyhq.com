/**
 * First-touch attribution, kept in the browser until the visitor converts.
 * Stored once per visitor (localStorage) so a later direct visit doesn't
 * overwrite the campaign that actually brought them in.
 */

const KEY = "wexley:attribution";
const UTM_KEYS = ["source", "medium", "campaign", "term", "content"] as const;

export type Attribution = {
  utm: Partial<Record<(typeof UTM_KEYS)[number], string>>;
  referrer?: string;
  landingPath?: string;
};

export function captureAttribution() {
  try {
    if (localStorage.getItem(KEY)) return;
    const params = new URLSearchParams(window.location.search);
    const utm: Attribution["utm"] = {};
    for (const k of UTM_KEYS) {
      const v = params.get(`utm_${k}`);
      if (v) utm[k] = v.slice(0, 200);
    }
    const referrer =
      document.referrer && !document.referrer.startsWith(window.location.origin)
        ? document.referrer.slice(0, 2000)
        : undefined;
    const value: Attribution = {
      utm,
      referrer,
      landingPath: (window.location.pathname + window.location.search).slice(0, 2000),
    };
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Storage can be unavailable (private mode, blocked cookies); attribution is best-effort.
  }
}

export function readAttribution(): Attribution {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Attribution;
  } catch {
    // ignore
  }
  return { utm: {} };
}
