import { afterEach, expect, it, vi } from "vitest";
import { httpClient } from "~/shared/api/httpClient";
import { deviceName, sessionService } from "./sessionService";

afterEach(() => { vi.restoreAllMocks(); });

it("nombra el dispositivo de cada sesión", () => {
  expect(deviceName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36 Edg/143.0")).toBe("Edge en Windows");
  expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1")).toBe("Safari en iPhone");
  expect(deviceName("Mozilla/5.0 (Linux; Android 15) Chrome/143.0 Mobile Safari/537.36")).toBe("Chrome en Android");
  expect(deviceName(null)).toBe("Dispositivo desconocido");
});

it("cierra una sesión o todas las demás", async () => {
  const post = vi.spyOn(httpClient, "post").mockResolvedValueOnce(undefined).mockResolvedValueOnce({ closedCount: 2 });
  await sessionService.revoke("s1");
  await expect(sessionService.closeOthers()).resolves.toBe(2);
  expect(post.mock.calls.map(([url]) => url)).toEqual(["/auth/sessions/s1/revoke", "/auth/logout-others"]);
});
