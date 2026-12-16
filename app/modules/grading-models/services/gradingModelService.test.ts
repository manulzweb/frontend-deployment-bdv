import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Simula el backend: token, CSRF y una respuesta fija para el resto de llamadas. */
function backend(status: number, body: unknown) {
  const calls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "c" });
    calls.push(`${init?.method ?? "GET"} ${url.replace(API, "")}`);
    return json(status, body);
  }) as typeof fetch;
  return calls;
}

async function loadService() {
  vi.resetModules();
  return import("./gradingModelService");
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("gradingModelService (contrato HU-03 con las reglas REST del backend)", () => {
  it("lista las versiones de la IES con el formato paginado", async () => {
    const calls = backend(200, {
      data: [{ id: "v1", status: "DRAFT" }],
      meta: { page: 1, limit: 100, total: 1, totalPages: 1, hasNext: false, hasPrev: false },
    });
    const { gradingModelService } = await loadService();
    const list = await gradingModelService.getByInstitution("ies-1");
    expect(list.map((v) => v.id)).toEqual(["v1"]);
    expect(calls).toEqual(["GET /ies/ies-1/grading-model-versions?page=1&limit=100"]);
  });

  it("publica con POST /:versionId/publish", async () => {
    const calls = backend(200, { id: "v1", status: "PUBLISHED" });
    const { gradingModelService } = await loadService();
    await gradingModelService.publishVersion("ies-1", "v1", { fromPeriodId: "p1", programId: null });
    expect(calls).toEqual(["POST /ies/ies-1/grading-model-versions/v1/publish"]);
  });

  it("explica en español que el servicio aún no existe cuando el backend responde 404", async () => {
    backend(404, { message: "Cannot POST /api/v1/ies/ies-1/grading-model-versions" });
    const { gradingModelService, GRADING_MODEL_API_MISSING } = await loadService();
    await expect(gradingModelService.createVersion("ies-1", {} as never)).rejects.toThrow(GRADING_MODEL_API_MISSING);
  });
});
