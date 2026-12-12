/*

Author : Rajveer Sharma
Date : 11 Dec 2026
@ Nxtwave

*/

/**
 * A page opened before a new version of NxtOne went live still calls the old version's server actions, which the
 * new server doesn't have ("Server Action … was not found on the server"). Nothing was saved; reloading the page
 * fixes it. Screens that hold unsaved work keep it in sessionStorage so the reload doesn't lose it.
 */
export function isStaleDeploy(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /Server Action .*was not found on the server|Failed to find Server Action/i.test(message);
}

export const STALE_DEPLOY_TEXT = "NxtOne was updated while this page was open, so nothing was saved yet.";

/** Reads a JSON draft kept in this tab; null if missing, unreadable or older than maxAgeMs. */
export function readDraft<T>(key: string, maxAgeMs = 6 * 60 * 60 * 1000): T | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; value?: T };
    if (typeof parsed.at !== "number" || Date.now() - parsed.at > maxAgeMs || parsed.value === undefined) return null;
    return parsed.value;
  } catch {
    return null;
  }
}

/** Keeps (value) or drops (null) a draft for this tab. Storage errors (private mode, full) are ignored. */
export function writeDraft<T>(key: string, value: T | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), value }));
  } catch {
    // Nothing to do: the draft is a safety net only.
  }
}
