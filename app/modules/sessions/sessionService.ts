import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";

const sessionSchema = z.object({
  id: z.string(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  /** The session of this request. */
  current: z.boolean(),
});
export type OpenSession = z.infer<typeof sessionSchema>;

export const sessionService = {
  /** Newest first. */
  async page(page: number, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), limit: "10" });
    return parsePage(sessionSchema, await httpClient.get<unknown>(`/auth/sessions?${params}`, { signal }), "las sesiones");
  },

  async revoke(id: string): Promise<void> {
    await httpClient.post<unknown>(`/auth/sessions/${encodeURIComponent(id)}/revoke`);
  },

  /** Closes every session but this one and says how many. */
  async closeOthers(): Promise<number> {
    return z.object({ closedCount: z.number().int() }).parse(await httpClient.post<unknown>("/auth/logout-others")).closedCount;
  },
};

/** "Chrome en Windows"; browsers that imitate others are checked first. */
export function deviceName(userAgent: string | null): string {
  const find = (options: Array<[RegExp, string]>) => options.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];
  const browser = find([
    [/Edg/i, "Edge"], [/OPR|Opera/i, "Opera"], [/SamsungBrowser/i, "Samsung Internet"],
    [/Firefox|FxiOS/i, "Firefox"], [/Chrome|CriOS/i, "Chrome"], [/Safari/i, "Safari"],
  ]);
  const system = find([
    [/Android/i, "Android"], [/iPhone/i, "iPhone"], [/iPad/i, "iPad"],
    [/Windows/i, "Windows"], [/Mac OS/i, "Mac"], [/Linux/i, "Linux"],
  ]);
  return [browser, system].filter(Boolean).join(" en ") || "Dispositivo desconocido";
}
