import { afterEach, describe, expect, it, vi } from "vitest";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const meta = { page: 1, limit: 100, total: 1, totalPages: 1, hasNext: false, hasPrev: false };
const record = {
  id: "t-1", periodId: "p-1", periodCode: "2026-1", semester: 3, estimatedGrade: 3.75, finalGrade: null,
  normalizedGrade: null, academicStatus: "IN_PROGRESS", status: "OPEN",
  components: [{ id: "c-1", position: 1, name: "Corte 1", weightPct: 30, required: true }],
  cutoffGrades: [{ id: "g-1", componentId: "c-1", grade: 3.5, status: "SUBMITTED" }],
};

async function serviceWith(status: number, body: unknown) {
  const urls: string[] = [];
  globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    if (url === `${API}/auth/refresh`) return json(200, { token: "t" });
    urls.push(url.replace(API, ""));
    return json(status, body);
  }) as typeof fetch;
  vi.resetModules();
  const { academicResultsService } = await import("./academicResultsService");
  return { urls, service: academicResultsService };
}

afterEach(() => { globalThis.fetch = fetchOriginal; });

describe("academicResultsService (GET /api/v1/tracking-records)", () => {
  it("asks only for the beneficiary and lists the newest period first", async () => {
    const { urls, service } = await serviceWith(200, { data: [record, { ...record, id: "t-2", periodCode: "2026-2" }], meta });
    const results = await service.listByBeneficiary("ben-1");
    expect(urls).toEqual(["/tracking-records?page=1&limit=100&beneficiaryId=ben-1"]);
    expect(results.map((result) => result.periodCode)).toEqual(["2026-2", "2026-1"]);
  });

  it("keeps the figures exactly as the backend sends them", async () => {
    const { service } = await serviceWith(200, { data: [record], meta });
    const [result] = await service.listByBeneficiary("ben-1");
    expect(result).toMatchObject({ estimatedGrade: 3.75, finalGrade: null, normalizedGrade: null, academicStatus: "IN_PROGRESS" });
  });

  it("rejects an unknown academic status instead of guessing one", async () => {
    const { service } = await serviceWith(200, { data: [{ ...record, academicStatus: "OTHER" }], meta });
    await expect(service.listByBeneficiary("ben-1")).rejects.toThrow("no tiene el formato esperado");
  });

  it("propagates an API failure", async () => {
    const { service } = await serviceWith(500, { message: "Internal server error" });
    await expect(service.listByBeneficiary("ben-1")).rejects.toMatchObject({ status: 500 });
  });
});
