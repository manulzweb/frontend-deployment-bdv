import { onSesionCambia } from "~/features/auth/auth";

/**
 * What the user left in each modal (typed text, open tab, filters), so that closing it by accident
 * loses nothing. It lives only in memory, never in the browser storage: some forms hold sensitive
 * student data. It is cleared when the session ends.
 *
 * `base` is the starting value the draft was written over: when the record changes on the server the
 * base changes too, and the old draft is ignored instead of overwriting the newer data.
 */
interface Draft { base: string; value: unknown }

const drafts = new Map<string, Draft>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function subscribeDrafts(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const draftEntry = (key: string) => drafts.get(key);

/** The draft of `key`, or `undefined` when there is none or it was written over another base. */
export function recallDraft<T>(key: string, base: string, entry = drafts.get(key)): T | undefined {
  return entry?.base === base ? (entry.value as T) : undefined;
}

/** Saves the draft; a value equal to its base is no draft at all, so it is forgotten. */
export function saveDraft(key: string, base: string, value: unknown) {
  if (JSON.stringify(value) === base) {
    if (!drafts.delete(key)) return;
  } else drafts.set(key, { base, value });
  notify();
}

/** Forgets `key` and everything under it (`key/…`): after saving, or when the user cancels. */
export function forgetDraft(key: string) {
  let found = false;
  for (const stored of [...drafts.keys()]) {
    if (stored === key || stored.startsWith(`${key}/`)) found = drafts.delete(stored) || found;
  }
  if (found) notify();
}

export function clearDrafts() {
  drafts.clear();
  notify();
}

if (typeof window !== "undefined") onSesionCambia((usuario) => { if (!usuario) clearDrafts(); });
