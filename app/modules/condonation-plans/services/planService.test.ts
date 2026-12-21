import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** A plan as `GET /api/v1/condonation-plans` returns it (`planSummaryResponseSchema`). */
const plan = (id: string, status = "IN_REVIEW") => ({
  id, iesId: "ies-1", beneficiaryId: `ben-${id}`, periodId: "per-1", modality: "Voluntariado", year: 2026,
  objectives: "Apoyar", description: null, durationValue: 12, durationUnit: "WEEKS", intensityHours: 80,
  startDate: "2026-04-06", endDate: "2026-06-04", status, isLocked: true, reviewNotes: null, version: 1,
  rejectionCount: 0, trafficLight: null, createdById: "u-1", approvedById: null, approvedAt: null,
  createdAt: "2026-04-01T13:00:00.000Z", updatedAt: "2026-04-01T13:00:00.000Z",
});
const meta = (page: number, hasNext: boolean, total = 3) => ({ page, limit: 100, total, totalPages: 2, hasNext, hasPrev: page > 1 });

function backend(pages: unknown[]) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    if (url === `${API}/csrf-token`) return json(200, { csrfToken: "c" });
    urls.push(url.replace(API, ""));
    return json(200, pages.shift());
  }) as typeof fetch;
  return urls;
}

async function loadService() {
  vi.resetModules();
  return (await import("./planService")).planService;
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("planService (GET /api/v1/condonation-plans)", () => {
  it("pide una página con el año y la IES", async () => {
    const urls = backend([{ data: [plan("a")], meta: meta(1, false, 1) }]);
    const { data, meta: pageMeta } = await (await loadService()).page({ year: 2026, iesId: "ies-1", page: 1, limit: 20 });
    expect(data.map((p) => p.id)).toEqual(["a"]);
    expect(pageMeta.total).toBe(1);
    expect(urls).toEqual(["/condonation-plans?page=1&limit=20&year=2026&iesId=ies-1"]);
  });

  it("une todas las páginas y omite la IES vacía", async () => {
    const urls = backend([
      { data: [plan("a"), plan("b", "REJECTED")], meta: meta(1, true) },
      { data: [plan("c", "COMPLETED")], meta: meta(2, false) },
    ]);
    const list = await (await loadService()).all({ year: 2026, iesId: "" });
    expect(list.map((p) => p.status)).toEqual(["IN_REVIEW", "REJECTED", "COMPLETED"]);
    expect(urls).toEqual(["/condonation-plans?page=1&limit=100&year=2026", "/condonation-plans?page=2&limit=100&year=2026"]);
  });

  it("rechaza un estado desconocido", async () => {
    backend([{ data: [plan("a", "UNKNOWN")], meta: meta(1, false, 1) }]);
    await expect((await loadService()).page({ year: 2026, page: 1, limit: 20 })).rejects.toThrow("planes de condonación");
  });
});

describe("planService one plan (GET and PATCH /api/v1/condonation-plans/:id)", () => {
  const detail = {
    ...plan("a", "IN_PROGRESS"),
    activities: [{ id: "act-1", catalogItemId: "cat-1", description: null, committedHours: 80 }],
    progress: { completedHours: 20, totalIntensityHours: 80, completionPercentage: 25 },
    evidenceCounts: { PENDING: 1, ACCEPTED: 2, REJECTED: 0 },
  };

  it("reads the plan with its activities, hours and evidence count", async () => {
    const urls = backend([detail]);
    const found = await (await loadService()).getById("a");
    expect(found.activities).toHaveLength(1);
    expect(found.progress.completionPercentage).toBe(25);
    expect(found.evidenceCounts.ACCEPTED).toBe(2);
    expect(urls).toEqual(["/condonation-plans/a"]);
  });

  it("corrects the plan with PATCH and returns the updated detail", async () => {
    const urls = backend([{ ...detail, status: "DRAFT", modality: "Servicio social comunitario" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const updated = await (await loadService()).update("a", { modality: "Servicio social comunitario" });
    expect(updated.modality).toBe("Servicio social comunitario");
    expect(urls).toEqual(["/condonation-plans/a"]);
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/condonation-plans/a"))?.[1];
    expect(init?.method).toBe("PATCH");
    expect(JSON.parse(String(init?.body))).toEqual({ modality: "Servicio social comunitario" });
  });

  it("sends the plan to review with POST /:id/submit", async () => {
    const urls = backend([{ ...detail, status: "IN_REVIEW" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const submitted = await (await loadService()).submit("a");
    expect(submitted.status).toBe("IN_REVIEW");
    expect(urls).toEqual(["/condonation-plans/a/submit"]);
    expect(fetchMock.mock.calls.find(([url]) => String(url).endsWith("/submit"))?.[1]?.method).toBe("POST");
  });

  it("rejects a response without the progress", async () => {
    backend([{ ...detail, progress: undefined }]);
    await expect((await loadService()).getById("a")).rejects.toThrow("formato esperado");
  });
});
