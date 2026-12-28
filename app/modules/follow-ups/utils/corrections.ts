/**
 * Whether a returned record already has a saved correction. The API does not say when a record was
 * returned, so this browser remembers it until the closure is requested again.
 */
const key = (recordId: string) => `bdv:tracking-corrected:${recordId}`;

export function hasCorrection(recordId: string): boolean {
  try { return localStorage.getItem(key(recordId)) === "1"; } catch { return false; }
}

export function markCorrection(recordId: string, corrected: boolean) {
  try {
    if (corrected) localStorage.setItem(key(recordId), "1");
    else localStorage.removeItem(key(recordId));
  } catch { /* Storage blocked: only this modal remembers it. */ }
}
