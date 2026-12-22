/** What the UI shows for a plan without observations. */
export const NO_OBSERVATIONS = "Sin observaciones.";

/** Saved observations as the form edits them: the placeholder counts as empty. */
export function observationsValue(saved: string | null | undefined): string {
  const text = saved?.trim() ?? "";
  return text === NO_OBSERVATIONS ? "" : text;
}

/**
 * The `observations` part of a create or update body. The backend takes them as optional but refuses
 * an empty text, so they are left out. A PATCH without them keeps the saved ones and `null` is not
 * accepted either: clearing them in a correction sends the placeholder instead.
 */
export function observationsPayload(text: string, saved?: string | null): { observations?: string } {
  const observations = text.trim();
  if (observations) return { observations };
  return observationsValue(saved) ? { observations: NO_OBSERVATIONS } : {};
}
