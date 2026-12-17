import { ApiError } from "~/shared/api/httpClient";

/** Readable message of any failure. */
export const errorText = (error: unknown, fallback: string) => (error instanceof Error && error.message ? error.message : fallback);

/** Server conflicts that belong next to a field instead of the form banner. */
export function fieldConflict(error: unknown): { field: "documentNumber" | "email"; message: string } | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  if (/document/i.test(error.message)) return { field: "documentNumber", message: "Este número de documento ya está registrado." };
  if (/e-?mail|correo/i.test(error.message)) return { field: "email", message: "Este correo electrónico ya está registrado." };
  return null;
}
