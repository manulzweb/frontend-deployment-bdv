import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const usuario = {
  id: "u1", email: "ana@example.com", name: "Ana Pérez", role: "IES_OPERATOR", status: "ACTIVE",
  iesId: "ies-1", studentId: null, createdAt: "2026-12-15T13:46:33.932Z", updatedAt: "2026-12-15T13:46:33.932Z",
};
const meta = { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false };

/** Simula el backend: token, CSRF y la respuesta del endpoint probado. */
function backend(respuesta: Response) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "c" });
    calls.push({ method: init.method ?? "GET", url: url.replace(API, ""), body: init.body ? JSON.parse(String(init.body)) : undefined });
    return respuesta.clone();
  }) as typeof fetch;
  return calls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./userService")).userService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("userService (BDV-021, /api/v1/users)", () => {
  it("propaga la cancelación de una consulta de usuarios", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).endsWith("/auth/refresh")) return json(200, { token: "t" });
      expect(init?.signal).toBe(controller.signal);
      return json(200, { data: [usuario], meta });
    });
    globalThis.fetch = fetchMock as typeof fetch;
    const service = await loadService();
    await service.list({}, controller.signal);
    controller.abort();
    await expect(service.list({}, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("lista con filtros y valida la página", async () => {
    const calls = backend(json(200, { data: [usuario], meta }));
    const page = await (await loadService()).list({ page: 2, role: "IES_OPERATOR", search: " ana " });
    expect(calls[0]).toMatchObject({ method: "GET", url: "/users?page=2&limit=20&role=IES_OPERATOR&search=ana" });
    expect(page.data[0].email).toBe("ana@example.com");
  });

  it("rechaza una respuesta que no cumple el contrato", async () => {
    backend(json(200, { data: [{ ...usuario, role: "ROOT" }], meta }));
    await expect((await loadService()).list()).rejects.toMatchObject({ code: "respuesta_invalida" });
  });

  it("cambia el estado con PATCH /users/:id/status y motivo", async () => {
    const calls = backend(json(200, { ...usuario, status: "INACTIVE" }));
    const user = await (await loadService()).setStatus("u1", "INACTIVE", "Retiro de la IES");
    expect(calls[0]).toEqual({ method: "PATCH", url: "/users/u1/status", body: { status: "INACTIVE", reason: "Retiro de la IES" } });
    expect(user.status).toBe("INACTIVE");
  });

  it.each(["ACTIVE", "INACTIVE"] as const)("envía %s con el motivo y codifica el id", async (status) => {
    const calls = backend(json(200, { ...usuario, status }));
    await expect((await loadService()).setStatus("u/1", status, "Cambio de cargo")).resolves.toMatchObject({ status });
    expect(calls[0]).toEqual({ method: "PATCH", url: "/users/u%2F1/status", body: { status, reason: "Cambio de cargo" } });
  });

  it("crea con POST /users", async () => {
    const calls = backend(json(201, usuario));
    await (await loadService()).create({ email: "ana@example.com", name: "Ana Pérez", role: "IES_OPERATOR", iesId: "ies-1" });
    expect(calls[0]).toMatchObject({ method: "POST", url: "/users", body: { role: "IES_OPERATOR", iesId: "ies-1" } });
  });

  it("lee las IES para el selector del operador", async () => {
    const calls = backend(json(200, { data: [{ id: "ies-1", name: "Universidad", status: "ACTIVE", taxId: "9" }], meta }));
    expect(await (await loadService()).listIes()).toEqual([{ id: "ies-1", name: "Universidad", status: "ACTIVE" }]);
    expect(calls[0].url).toBe("/ies?limit=100");
  });

  it("convierte el 409 del backend en un error con el mensaje recibido", async () => {
    backend(json(409, { message: "Deactivating this account would leave the program without an active administrator.", statusCode: 409 }));
    await expect((await loadService()).setStatus("u1", "INACTIVE", "Prueba de cierre")).rejects.toMatchObject({ status: 409 });
  });
});
