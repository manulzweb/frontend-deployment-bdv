import { afterEach, describe, expect, it, vi } from "vitest";
import { describeUserAgent, listSessions, logoutOtherSessions, revokeSession } from "./sessions";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("describeUserAgent", () => {
  it("traduce user agents comunes a navegador y sistema operativo", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ),
    ).toEqual({ browser: "Chrome", os: "Windows", mobile: false, label: "Chrome en Windows" });

    expect(
      describeUserAgent(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      ),
    ).toEqual({ browser: "Edge", os: "Windows", mobile: false, label: "Edge en Windows" });

    expect(
      describeUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({ browser: "Safari", os: "iOS", mobile: true, label: "Safari en iOS" });

    expect(describeUserAgent(null)).toEqual({
      browser: "Dispositivo sin identificar",
      os: null,
      mobile: false,
      label: "Dispositivo sin identificar",
    });
  });
});

describe("sessions service (BDV-023)", () => {
  it("lista sesiones paginadas desde GET /auth/sessions", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const requested: string[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      requested.push(url.replace(API, ""));
      return json(200, {
        data: [
          {
            id: "sess-current",
            ipAddress: "181.50.10.1",
            userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36",
            createdAt: "2026-12-29T10:00:00.000Z",
            expiresAt: "2027-01-05T10:00:00.000Z",
            current: true,
          },
          {
            id: "sess-other",
            ipAddress: null,
            userAgent: "Mozilla/5.0 (Android 14; Mobile) Firefox/132.0",
            createdAt: "2026-12-28T09:00:00.000Z",
            expiresAt: "2027-01-04T09:00:00.000Z",
            current: false,
          },
        ],
        meta: { page: 1, limit: 10, total: 2, totalPages: 1, hasNext: false, hasPrev: false },
      });
    }) as typeof fetch;

    const result = await listSessions({ page: 1, limit: 10 });
    expect(requested).toEqual(["/auth/sessions?page=1&limit=10"]);
    expect(result.data).toHaveLength(2);
    expect(result.data[0].current).toBe(true);
    expect(result.data[1].ipAddress).toBeNull();
  });

  it("maneja 204 No Content sin error de JSON en revokeSession", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const calls: Array<{ method: string; path: string; csrf: string | null }> = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf-1" });
      calls.push({
        method: init.method ?? "GET",
        path: url.replace(API, ""),
        csrf: new Headers(init.headers).get("X-CSRF-Token"),
      });
      if (url === `${API}/auth/sessions/sess-other/revoke` && init.method === "POST") {
        return new Response(null, { status: 204 });
      }
      return json(404, {});
    }) as typeof fetch;

    await expect(revokeSession("sess-other")).resolves.toBeUndefined();
    expect(calls).toEqual([
      { method: "POST", path: "/auth/sessions/sess-other/revoke", csrf: "csrf-1" },
    ]);
  });

  it("envía POST /auth/logout-others y retorna closedCount", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/csrf-token`) return json(200, { csrfToken: "csrf-1" });
      if (url === `${API}/auth/logout-others` && init.method === "POST") {
        return json(200, { closedCount: 3 });
      }
      return json(404, {});
    }) as typeof fetch;

    await expect(logoutOtherSessions()).resolves.toEqual({ closedCount: 3 });
  });
});
