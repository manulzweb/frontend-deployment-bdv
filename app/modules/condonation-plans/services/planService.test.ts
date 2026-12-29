import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** A plan as `GET /api/v1/condonation-plans` returns it (`planSummaryResponseSchema`). */
const plan = (id: string, status = "IN_REVIEW") => ({
  id, iesId: "ies-1", beneficiaryId: `ben-${id}`, periodId: "per-1", modality: "Voluntariado", year: 2026,
  observations: "Apoyar", durationValue: 12, durationUnit: "WEEKS", intensityHours: 80,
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
  it.each([10, 20, 30])("pide %i planes por página con el año y la IES", async (limit) => {
    const urls = backend([{ data: [plan("a")], meta: meta(1, false, 1) }]);
    const { data, meta: pageMeta } = await (await loadService()).page({ year: 2026, iesId: "ies-1", page: 1, limit });
    expect(data.map((p) => p.id)).toEqual(["a"]);
    expect(pageMeta.total).toBe(1);
    expect(urls).toEqual([`/condonation-plans?page=1&limit=${limit}&year=2026&iesId=ies-1`]);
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

  it("cierra, consulta y reabre un acta sin usar estados antiguos", async () => {
    const record = {
      planId: "a", beneficiaryId: "ben-a", periodId: "per-1", approvedById: "u", issuedAt: detail.createdAt,
      reason: "Cumplió", completedHours: 84, committedHours: 80, acceptedEvidences: 2,
      status: "GRADUATED", cause: "CONDONATION",
    };
    const urls = backend([record, record, {
      ...record, cause: "GRADUATION", reopenedById: "u", reopenedAt: detail.updatedAt, reason: "Corrección",
    }, { ...detail, status: "ANNULLED" }]);
    const service = await loadService();
    expect(await service.close("a", " Cumplió ", true)).toEqual(record);
    expect(await service.closure("a")).toEqual(record);
    expect(await service.reopen("a", " Corrección ")).toMatchObject({ cause: "GRADUATION" });
    expect((await service.annul("b", " Duplicado ")).status).toBe("ANNULLED");
    expect(urls).toEqual(["/condonation-plans/a/close", "/condonation-plans/a/closure",
      "/condonation-plans/a/reopen", "/condonation-plans/b/annul"]);
    const posts = vi.mocked(fetch).mock.calls.filter(([url, init]) => String(url).includes("/condonation-plans/") && init?.method === "POST");
    expect(posts.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
      { reason: "Cumplió", requirementsVerified: true }, { reason: "Corrección" }, { reason: "Duplicado" },
    ]);
    await expect(service.reopen("a", " ")).rejects.toThrow();
    await expect(service.annul("b", "x".repeat(501))).rejects.toThrow();
    expect(urls).toHaveLength(4);
  });

  it("reads the plan with its activities, hours and evidence count", async () => {
    const urls = backend([detail]);
    const found = await (await loadService()).getById("a");
    expect(found.activities).toHaveLength(1);
    expect(found.progress.completionPercentage).toBe(25);
    expect(found.evidenceCounts.ACCEPTED).toBe(2);
    expect(urls).toEqual(["/condonation-plans/a"]);
  });

  it("reads a plan without observations", async () => {
    backend([{ ...detail, observations: null }]);
    expect((await (await loadService()).getById("a")).observations).toBeNull();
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

  it("rejects a plan in review with its observations", async () => {
    const urls = backend([{ ...detail, status: "REJECTED", reviewNotes: "Faltan horas", rejectionCount: 1 }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const reviewed = await (await loadService()).review("a", "REJECT", "  Faltan horas ");
    expect(reviewed.status).toBe("REJECTED");
    expect(urls).toEqual(["/condonation-plans/a/review"]);
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/review"))?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ decision: "REJECT", observations: "Faltan horas" });
  });

  it("returns a rejected plan to its student with POST /:id/return", async () => {
    const urls = backend([{ ...detail, status: "RETURNED", reviewNotes: "Sube el certificado" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const returned = await (await loadService()).returnToStudent("a", "  Sube el certificado ");
    expect(returned.status).toBe("RETURNED");
    expect(urls).toEqual(["/condonation-plans/a/return"]);
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/return"))?.[1];
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ observations: "Sube el certificado" });
  });

  it("sends the answer of the student with POST /:id/submit-correction", async () => {
    const urls = backend([{ ...detail, status: "CORRECTED", reviewNotes: "Ya lo subí" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const corrected = await (await loadService()).submitCorrection("a", " Ya lo subí ");
    expect(corrected.status).toBe("CORRECTED");
    expect(urls).toEqual(["/condonation-plans/a/submit-correction"]);
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/submit-correction"))?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ observations: "Ya lo subí" });
  });

  it("approves without observations when the comment is empty", async () => {
    backend([{ ...detail, status: "APPROVED" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    await (await loadService()).review("a", "APPROVE", "   ");
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/review"))?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ decision: "APPROVE" });
  });

  it("records an executed activity with POST /:id/activities and returns the progress", async () => {
    const execution = {
      id: "ex-1", planId: "a", planActivityId: "act-1", executedOn: "2026-12-20", hours: 4.5, description: "Tutoría",
      createdAt: "2026-12-20T15:00:00.000Z", progress: { completedHours: 24.5, totalIntensityHours: 80, completionPercentage: 30.63 },
    };
    const urls = backend([execution]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const payload = { planActivityId: "act-1", executedOn: "2026-12-20", hours: 4.5, description: "Tutoría" };
    const recorded = await (await loadService()).recordExecution("a", payload);
    expect(recorded.progress.completedHours).toBe(24.5);
    expect(urls).toEqual(["/condonation-plans/a/activities"]);
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/activities"))?.[1];
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(payload);
  });

  it("presents the report with POST /:id/submit-report", async () => {
    const urls = backend([{ ...detail, status: "REPORT_SUBMITTED" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const reported = await (await loadService()).submitReport("a");
    expect(reported.status).toBe("REPORT_SUBMITTED");
    expect(urls).toEqual(["/condonation-plans/a/submit-report"]);
    expect(fetchMock.mock.calls.find(([url]) => String(url).endsWith("/submit-report"))?.[1]?.method).toBe("POST");
  });

  it("evaluates the report with POST /:id/evaluate", async () => {
    const urls = backend([{ ...detail, status: "PARTIAL", trafficLight: "YELLOW", reviewNotes: "Faltaron horas" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    const evaluated = await (await loadService()).evaluate("a", "PARTIAL", " Faltaron horas ");
    expect(evaluated.trafficLight).toBe("YELLOW");
    expect(urls).toEqual(["/condonation-plans/a/evaluate"]);
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/evaluate"))?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ result: "PARTIAL", observations: "Faltaron horas" });
  });

  it("evaluates without observations when they are empty", async () => {
    backend([{ ...detail, status: "COMPLETED", trafficLight: "GREEN" }]);
    const fetchMock = vi.mocked(globalThis.fetch);
    await (await loadService()).evaluate("a", "COMPLETED", "  ");
    const init = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/evaluate"))?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ result: "COMPLETED" });
  });

  it("sends the status, period and beneficiary filters", async () => {
    const urls = backend([{ data: [], meta: meta(1, false, 0) }]);
    await (await loadService()).page({ year: 2026, status: "IN_REVIEW", periodId: "per-1", beneficiaryId: "ben-1", page: 1, limit: 20 });
    const params = new URLSearchParams(urls[0].split("?")[1]);
    expect(params.get("status")).toBe("IN_REVIEW");
    expect(params.get("periodId")).toBe("per-1");
    expect(params.get("beneficiaryId")).toBe("ben-1");
    expect(params.has("iesId")).toBe(false);
  });

  it("lists the versions with GET /:id/versions", async () => {
    const version = {
      id: "v-2", version: 2, status: "APPROVED", comment: "Completo", submittedById: "u-1", submittedAt: "2026-12-21T14:44:00.000Z",
      content: {
        periodId: "per-1", modality: "Voluntariado", year: 2026, observations: "Apoyar", durationValue: 28,
        durationUnit: "HOURS", intensityHours: 28, startDate: "2026-12-21", endDate: "2026-12-31",
        activities: [{ catalogItemId: "c-1", description: null, committedHours: 28 }],
      },
    };
    const urls = backend([{ data: [version, { ...version, id: "v-1", version: 1, status: "REJECTED", content: null }], meta: meta(1, false, 2) }]);
    const versions = await (await loadService()).versions("a");
    expect(versions.map((v) => [v.version, v.status])).toEqual([[2, "APPROVED"], [1, "REJECTED"]]);
    expect(versions[1].content).toBeNull();
    expect(urls[0].startsWith("/condonation-plans/a/versions")).toBe(true);
  });

  it("rejects a response without the progress", async () => {
    backend([{ ...detail, progress: undefined }]);
    await expect((await loadService()).getById("a")).rejects.toThrow("formato esperado");
  });
});
