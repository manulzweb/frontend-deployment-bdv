import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const ies = (id: string) => ({
  id, name: `IES ${id}`, taxId: "900000001-1", contactInfo: { email: "contact@example.com" },
  status: "ACTIVE", createdAt: "2026-12-15T13:46:33.045Z", updatedAt: "2026-12-15T13:46:33.045Z",
});
const meta = (page: number, hasNext: boolean) => ({ page, limit: 100, total: 0, totalPages: 0, hasNext, hasPrev: page > 1 });

/** Simula el backend: token y las páginas de `/ies` en orden. */
function backend(paginas: unknown[]) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    urls.push(url.replace(API, ""));
    return json(200, paginas.shift());
  }) as typeof fetch;
  return urls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./institutionService")).institutionService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("institutionService.getAll (GET /api/v1/ies paginado)", () => {
  it("lee el formato { data, meta } y devuelve un arreglo", async () => {
    const urls = backend([{ data: [ies("a")], meta: meta(1, false) }]);
    const list = await (await loadService()).getAll({ search: " norte ", status: "ACTIVE" });
    expect(list.map((i) => i.id)).toEqual(["a"]);
    expect(urls).toEqual(["/ies?page=1&limit=100&search=norte&status=ACTIVE"]);
  });

  it("recorre las páginas mientras haya siguiente", async () => {
    const urls = backend([
      { data: [ies("a"), ies("b")], meta: meta(1, true) },
      { data: [ies("c")], meta: meta(2, false) },
    ]);
    expect((await (await loadService()).getAll()).map((i) => i.id)).toEqual(["a", "b", "c"]);
    expect(urls).toEqual(["/ies?page=1&limit=100", "/ies?page=2&limit=100"]);
  });

  it("acepta IES sin datos de contacto", async () => {
    backend([{ data: [{ ...ies("a"), contactInfo: null }], meta: meta(1, false) }]);
    expect((await (await loadService()).getAll())[0].contactInfo).toEqual({});
  });

  it("falla con un mensaje claro si llega el formato anterior (arreglo)", async () => {
    backend([[ies("a")]]);
    await expect((await loadService()).getAll()).rejects.toMatchObject({ message: expect.stringContaining("formato esperado") });
  });
});
