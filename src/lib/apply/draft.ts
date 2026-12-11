/**
 * Save an in-progress application in localStorage so a candidate who closes the tab
 * (or loses signal on a phone) doesn't start over. Only typed values are kept: never
 * the resume, which is uploaded and attached per attempt.
 */

export type DraftValues = {
  fields: Record<string, string>;
  answers: Record<string, string>;
};

type StoredDraft = DraftValues & { savedAt: number };

const PREFIX = "wexley:apply:";
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Access can throw (privacy modes, blocked storage).
    return null;
  }
}

function strings(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

export function hasDraftContent(values: DraftValues): boolean {
  return [...Object.values(values.fields), ...Object.values(values.answers)].some((v) => v.trim() !== "");
}

export function loadDraft(jobId: string, now = Date.now()): DraftValues | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(PREFIX + jobId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDraft>;
    if (typeof parsed.savedAt !== "number" || now - parsed.savedAt > DRAFT_TTL_MS) {
      store.removeItem(PREFIX + jobId);
      return null;
    }
    const draft = { fields: strings(parsed.fields), answers: strings(parsed.answers) };
    return hasDraftContent(draft) ? draft : null;
  } catch {
    return null;
  }
}

export function saveDraft(jobId: string, values: DraftValues, now = Date.now()): void {
  const store = storage();
  if (!store) return;
  try {
    if (!hasDraftContent(values)) {
      store.removeItem(PREFIX + jobId);
      return;
    }
    const stored: StoredDraft = { fields: values.fields, answers: values.answers, savedAt: now };
    store.setItem(PREFIX + jobId, JSON.stringify(stored));
  } catch {
    // Quota or blocked storage: drafts are a convenience, so fail quietly.
  }
}

export function clearDraft(jobId: string): void {
  try {
    storage()?.removeItem(PREFIX + jobId);
  } catch {
    // ignore
  }
}
