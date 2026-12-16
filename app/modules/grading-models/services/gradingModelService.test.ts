import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const meta = { page: 1, limit: 100, total: 1, totalPages: 1, hasNext: false, hasPrev: false };

/** Simula el backend: token, CSRF y una respuesta fija para el resto de llamadas. */
function backend(status: number, body: unknown) {
  const calls: { call: string; body: unknown }[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "c" });
    calls.push({ call: `${init?.method ?? "GET"} ${url.replace(API, "")}`, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return json(status, body);
  }) as typeof fetch;
  return calls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./gradingModelService")).gradingModelService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("gradingModelService (endpoints de HU-03 en bdv-backend develop)", () => {
  it("lee el catálogo paginado de /grading-models", async () => {
    const calls = backend(200, {
      data: [{ id: "m1", code: "M1", name: "Ponderado", modelType: "CUTOFFS", active: true, versions: [{ id: "v1", version: 1, status: "DRAFT" }] }],
      meta,
    });
    const models = await (await loadService()).listModels();
    expect(models[0].versions[0].id).toBe("v1");
    expect(calls.map((c) => c.call)).toEqual(["GET /grading-models?page=1&limit=100"]);
  });

  it("edita un borrador con PATCH /grading-model-versions/:id y lo publica sin cuerpo", async () => {
    const calls = backend(200, { id: "v1" });
    const service = await loadService();
    await service.updateDraft("v1", { scaleMin: 0 } as never);
    await service.publish("v1");
    expect(calls.map((c) => c.call)).toEqual([
      "PATCH /grading-model-versions/v1",
      "POST /grading-model-versions/v1/publish",
    ]);
  });

  it("asigna una versión publicada a la IES desde un periodo", async () => {
    const calls = backend(201, { id: "a1" });
    await (await loadService()).assign("ies-1", { versionId: "v1", fromPeriodId: "p1", programId: null, reason: null });
    expect(calls).toEqual([
      { call: "POST /ies/ies-1/grading-model-assignments", body: { versionId: "v1", fromPeriodId: "p1", programId: null, reason: null } },
    ]);
  });

  it("lista las asignaciones de la IES", async () => {
    const calls = backend(200, { data: [{ id: "a1", versionId: "v1", fromPeriodId: "p1", toPeriodId: null }], meta });
    const list = await (await loadService()).listAssignments("ies-1");
    expect(list[0].versionId).toBe("v1");
    expect(calls.map((c) => c.call)).toEqual(["GET /ies/ies-1/grading-model-assignments?page=1&limit=100"]);
  });
});
