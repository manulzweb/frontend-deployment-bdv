import { useCallback, useMemo, useSyncExternalStore } from "react";
import { draftEntry, recallDraft, saveDraft, subscribeDrafts } from "./draftMemory";

/**
 * `useState` that survives closing the modal. `key` names the modal and its record
 * (`user:<id>`); call `forgetDraft(key)` after saving or cancelling and the value goes back to
 * `initial`. Only for JSON values: no files, and never passwords.
 */
export function useRemembered<T>(key: string, initial: T): [T, (next: T | ((current: T) => T)) => void] {
  const base = JSON.stringify(initial);
  // Same reference while its content is the same, as `useState` would give.
  const start = useMemo(() => JSON.parse(base) as T, [base]);
  const entry = useSyncExternalStore(subscribeDrafts, () => draftEntry(key), () => undefined);
  const value = entry ? recallDraft<T>(key, base, entry) ?? start : start;
  const setValue = useCallback((next: T | ((current: T) => T)) => {
    const current = recallDraft<T>(key, base) ?? start;
    saveDraft(key, base, typeof next === "function" ? (next as (current: T) => T)(current) : next);
  }, [key, base, start]);
  return [value, setValue];
}
