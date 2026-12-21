import { ApiError } from "~/shared/api/httpClient";

/** Every message the server returned (400 on publish lists each unmet rule). */
export function apiProblems(error: unknown): string[] {
  if (!(error instanceof ApiError)) return [error instanceof Error ? error.message : "No se pudo completar la acción."];
  const details = error.details as { message?: unknown; errors?: unknown } | null;
  const list = Array.isArray(details?.message) ? details.message : Array.isArray(details?.errors) ? details.errors : null;
  const messages = (list ?? [])
    .map((item) => (typeof item === "string" ? item : typeof item === "object" && item && "message" in item ? String((item as { message: unknown }).message) : ""))
    .filter(Boolean);
  return messages.length > 1 ? messages : [error.message];
}
