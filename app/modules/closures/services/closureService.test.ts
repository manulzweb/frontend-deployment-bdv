import { afterEach, describe, expect, it, vi } from "vitest";
import { closureDetail, closureRow } from "../__fixtures__/closure";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function backend(answer: () => Response) {
  const calls: Array<{ method: string; path: string; body: unknown }> = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "c" });
    calls.push({ method: init?.method ?? "GET", path: url.replace(API, ""), body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return answer();
  }) as typeof fetch;
  return calls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./closureService")).closureService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("closureService", () => {
  it("lists the records with only the filters in use", async () => {
    const calls = backend(() => json(200, { data: [closureRow()], meta: { page: 1, limit: 20, total: 1, totalPages: 1, hasNext: false, hasPrev: false } }));
    const { data } = await (await loadService()).page({ status: "CLOSURE_REQUESTED", iesId: undefined, search: "", page: 1, limit: 20 });
    expect(data[0].beneficiaryName).toBe("Estudiante Simulado");
    expect(calls).toEqual([{ method: "GET", path: "/tracking-records?status=CLOSURE_REQUESTED&page=1&limit=20", body: undefined }]);
  });

  it("accepts a record still in progress", async () => {
    backend(() => json(200, closureDetail({ academicStatus: "IN_PROGRESS", finalGrade: null, normalizedGrade: null })));
    expect((await (await loadService()).getById("tr-1")).academicStatus).toBe("IN_PROGRESS");
  });

  it("runs each closure step on its endpoint", async () => {
    const calls = backend(() => json(200, closureDetail({ status: "CLOSURE_REQUESTED" })));
    const service = await loadService();
    expect((await service.requestClosure("tr-1")).status).toBe("CLOSURE_REQUESTED");
    await service.approve("tr-1");
    await service.returnForCorrection("tr-1", "  Revisar el corte 2 ");
    expect(calls).toEqual([
      { method: "POST", path: "/tracking-records/tr-1/request-closure", body: undefined },
      { method: "POST", path: "/tracking-records/tr-1/close", body: undefined },
      { method: "POST", path: "/tracking-records/tr-1/return-for-correction", body: { reason: "Revisar el corte 2" } },
    ]);
  });

  it("treats a risk not calculated yet as empty, and any other failure as an error", async () => {
    backend(() => json(404, { message: "Not Found" }));
    expect(await (await loadService()).risk("ben-1", "per-1")).toEqual([]);
    backend(() => json(403, { message: "Forbidden" }));
    await expect((await loadService()).risk("ben-1", "per-1")).rejects.toMatchObject({ status: 403 });
  });

  it("keeps the reason of a refused closure", async () => {
    backend(() => json(409, { message: "Cannot request or approve closure with pending cutoffs: Corte 2." }));
    await expect((await loadService()).requestClosure("tr-1")).rejects.toMatchObject({ status: 409, message: expect.stringContaining("Corte 2") });
  });
});
