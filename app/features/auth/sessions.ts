import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";

/** Matches `sessionResponseSchema` in `bdv-backend/app/src/modules/sessions/schemas/session-response.schema.ts`. */
export const sessionItemSchema = z.object({
  id: z.string().min(1),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  expiresAt: z.string(),
  current: z.boolean(),
});

export type ActiveSession = z.infer<typeof sessionItemSchema>;

const logoutOthersResponseSchema = z.object({
  closedCount: z.number().int().min(0),
});

export interface ListSessionsQuery {
  page?: number;
  limit?: number;
}

export interface UserAgentSummary {
  browser: string;
  os: string | null;
  mobile: boolean;
  label: string;
}

const BROWSER_MATCHERS: Array<[RegExp, string]> = [
  [/Edg(?:A|iOS)?\//i, "Edge"],
  [/OPR\/|Opera/i, "Opera"],
  [/Brave/i, "Brave"],
  [/SamsungBrowser\//i, "Samsung Internet"],
  [/CriOS\/|Chrome\//i, "Chrome"],
  [/FxiOS\/|Firefox\//i, "Firefox"],
  [/Safari\//i, "Safari"],
  [/curl\//i, "curl"],
  [/PostmanRuntime\//i, "Postman"],
];

const OS_MATCHERS: Array<[RegExp, string, boolean]> = [
  [/iPhone|iPad|iPod/i, "iOS", true],
  [/Android/i, "Android", true],
  [/Windows NT/i, "Windows", false],
  [/Mac OS X|Macintosh/i, "macOS", false],
  [/CrOS/i, "ChromeOS", false],
  [/Linux/i, "Linux", false],
];

/** Formats a raw User-Agent header into a readable browser + OS label. */
export function describeUserAgent(userAgent: string | null): UserAgentSummary {
  const raw = userAgent?.trim() ?? "";
  if (!raw) {
    return { browser: "Dispositivo sin identificar", os: null, mobile: false, label: "Dispositivo sin identificar" };
  }

  const browser = BROWSER_MATCHERS.find(([pattern]) => pattern.test(raw))?.[1] ?? "Navegador";
  const osMatch = OS_MATCHERS.find(([pattern]) => pattern.test(raw));
  const os = osMatch?.[1] ?? null;
  const mobile = osMatch?.[2] ?? /Mobile/i.test(raw);
  const label = os ? `${browser} en ${os}` : browser;

  return { browser, os, mobile, label };
}

/** Lists active sessions for the current account (`GET /auth/sessions`). */
export async function listSessions(query: ListSessionsQuery = {}, signal?: AbortSignal) {
  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 10),
  });
  const body = await httpClient.get<unknown>(`/auth/sessions?${params}`, { signal });
  return parsePage(sessionItemSchema, body, "las sesiones abiertas");
}

/** Revokes a single non-current session (`POST /auth/sessions/:id/revoke` -> 204 No Content). */
export async function revokeSession(sessionId: string): Promise<void> {
  await httpClient.post<void>(`/auth/sessions/${encodeURIComponent(sessionId)}/revoke`);
}

/** Closes every session except the one making the request (`POST /auth/logout-others`). */
export async function logoutOtherSessions(): Promise<{ closedCount: number }> {
  const body = await httpClient.post<unknown>("/auth/logout-others");
  const parsed = logoutOthersResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(0, "La respuesta del cierre de sesiones no tiene el formato esperado.", parsed.error.issues);
  }
  return parsed.data;
}
