import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Respuesta real de `GET /api/v1/academic-periods` del backend `develop`. */
const periodo = (id: string, status = "OPEN") => ({
  id, code: `SIM-${id}`, startDate: "2026-07-15T05:00:00.000Z", endDate: "2026-12-21T04:59:00.000Z",
  gradeDeadline: "2026-12-21T04:59:00.000Z", gradeCutoffWindows: [],
  selfReportWindows: [{ name: "September", startDate: "2026-09-01T05:00:00.000Z", endDate: "2026-09-15T04:59:00.000Z" }],
  status, createdAt: "2026-12-15T13:46:33.045Z", updatedAt: "2026-12-15T13:46:33.045Z",
});
const meta = (page: number, hasNext: boolean) => ({ page, limit: 100, total: 3, totalPages: 2, hasNext, hasPrev: page > 1 });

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
  return (await import("./periodService")).periodService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("periodService.getAll (GET /api/v1/academic-periods paginado)", () => {
  it("une todas las páginas en un arreglo y envía los filtros", async () => {
    const urls = backend([
      { data: [periodo("a"), periodo("b")], meta: meta(1, true) },
      { data: [periodo("c", "CLOSED")], meta: meta(2, false) },
    ]);
    const list = await (await loadService()).getAll({ search: " 2026 ", status: "OPEN" });
    expect(list.map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(urls).toEqual([
      "/academic-periods?page=1&limit=100&search=2026&status=OPEN",
      "/academic-periods?page=2&limit=100&search=2026&status=OPEN",
    ]);
  });

  it("sin filtros no envía parámetros vacíos", async () => {
    const urls = backend([{ data: [], meta: { ...meta(1, false), total: 0, totalPages: 0 } }]);
    expect(await (await loadService()).getAll({ search: "", status: "" })).toEqual([]);
    expect(urls).toEqual(["/academic-periods?page=1&limit=100"]);
  });

  it("rechaza un periodo con un estado desconocido", async () => {
    backend([{ data: [periodo("a", "ARCHIVED")], meta: meta(1, false) }]);
    await expect((await loadService()).getAll()).rejects.toMatchObject({ message: "La respuesta de periodos no tiene el formato esperado." });
  });

  it("rechaza el formato anterior (arreglo sin meta)", async () => {
    backend([[periodo("a")]]);
    await expect((await loadService()).getAll()).rejects.toMatchObject({ message: expect.stringContaining("formato esperado") });
  });
});

it.each([undefined, "Terminó el registro de notas"])("solicita el cierre de la IES con motivo opcional", async reason => {
  let body: unknown;
  const requests: string[] = [];
  globalThis.fetch = vi.fn(async (input, init) => {
    const url = String(input);
    if (url.endsWith("/auth/refresh")) return json(200, { token: "t" });
    if (url.endsWith("/csrf-token")) return json(200, { csrfToken: "token" });
    requests.push(url);
    expect(init?.method).toBe("POST");
    body = JSON.parse(String(init?.body));
    return json(200, { closed: false });
  });
  await (await loadService()).requestClosure("periodo", "ies", reason);
  expect(requests).toEqual([API + "/academic-periods/periodo/ies/ies/request-closure"]);
  expect(body).toEqual(reason ? { reason } : {});
});
