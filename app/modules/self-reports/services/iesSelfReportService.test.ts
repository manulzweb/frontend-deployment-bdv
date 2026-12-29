import { afterEach, describe, expect, it, vi } from "vitest";
import { apiFetch, AuthError, fetchAutenticado } from "~/features/auth/auth";
import {
  exportErrorText, filtersError, iesSelfReportService, NO_FILTERS, selfReportErrorText, type SelfReportFilters,
} from "./iesSelfReportService";
import { ApiError } from "~/shared/api/httpClient";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";

vi.mock("~/features/auth/auth", () => ({
  apiBaseUrl: () => "http://api.test/api/v1",
  apiFetch: vi.fn(),
  fetchAutenticado: vi.fn(),
  AuthError: class extends Error { constructor(message: string, public status: number) { super(message); } },
}));
const request = vi.mocked(fetchAutenticado);
const download = vi.mocked(apiFetch);
afterEach(() => { request.mockReset(); download.mockReset(); });

const UUID = "3f0c1c1e-6a53-4c1e-9d0a-1b2c3d4e5f60";
const row = {
  id: UUID, submittedAt: "2026-12-10T15:00:00.000Z", beneficiaryId: UUID, fullName: "Ana Pérez", documentNumber: "0012345",
  trend: "ON_ALERT", iesId: UUID, iesName: "IES Simulada", programId: UUID, programName: "Derecho", periodId: UUID,
  windowName: "Diciembre", formId: UUID,
};
const pageBody = (data: unknown[]) => ({
  data, meta: { page: 2, limit: 20, total: 21, totalPages: 2, hasNext: false, hasPrev: true },
});
const queryOf = (url: unknown) => Object.fromEntries(new URL(String(url), "http://api.test").searchParams);

const all: SelfReportFilters = { dateFrom: "2026-12-01", dateTo: "2026-12-31", documentNumber: " 0012345 ", iesId: "ies-1", programId: "prog-1" };
const cases: Array<[string, SelfReportFilters, Record<string, string>]> = [
  ["no filters", NO_FILTERS, {}],
  ["start date", { ...NO_FILTERS, dateFrom: "2026-12-01" }, { dateFrom: "2026-12-01" }],
  ["end date", { ...NO_FILTERS, dateTo: "2026-12-31" }, { dateTo: "2026-12-31" }],
  ["document", { ...NO_FILTERS, documentNumber: " 0012345 " }, { documentNumber: "0012345" }],
  ["university", { ...NO_FILTERS, iesId: "ies-1" }, { iesId: "ies-1" }],
  ["program", { ...NO_FILTERS, programId: "prog-1" }, { programId: "prog-1" }],
  ["all together", all, { dateFrom: "2026-12-01", dateTo: "2026-12-31", documentNumber: "0012345", iesId: "ies-1", programId: "prog-1" }],
];

describe("filters", () => {
  it.each(cases)("sends the list and the export the same filters: %s", async (_name, filters, expected) => {
    request.mockResolvedValueOnce(Response.json(pageBody([row])));
    download.mockResolvedValueOnce(new Response("xlsx"));
    await iesSelfReportService.page(filters, 2);
    await iesSelfReportService.export(filters);
    expect(queryOf(request.mock.calls[0][0])).toEqual({ ...expected, page: "2", limit: "20" });
    // No page or limit: the file holds the records of every page. The backend rejects unknown parameters.
    expect(queryOf(download.mock.calls[0][0])).toEqual({ ...expected, format: "SUMMARY" });
  });

  it("rejects an inverted date range and accepts a single day", () => {
    expect(filtersError({ ...NO_FILTERS, dateFrom: "2026-12-02", dateTo: "2026-12-01" })).not.toBe("");
    expect(filtersError({ ...NO_FILTERS, dateFrom: "2026-12-01", dateTo: "2026-12-01" })).toBe("");
    expect(filtersError({ ...NO_FILTERS, dateFrom: "2026-12-01" })).toBe("");
  });

  it("keeps the pagination of the backend and reports without trend", async () => {
    request.mockResolvedValueOnce(Response.json(pageBody([{ ...row, trend: null, programName: null }])));
    const { data, meta } = await iesSelfReportService.page(NO_FILTERS, 2);
    expect(data[0].trend).toBeNull();
    expect(meta).toMatchObject({ total: 21, totalPages: 2 });
  });
});

describe("export", () => {
  it("returns the file", async () => {
    download.mockResolvedValueOnce(new Response("xlsx"));
    expect(await (await iesSelfReportService.export(all)).text()).toBe("xlsx");
  });

  it("asks for the answers only when told to", async () => {
    download.mockResolvedValueOnce(new Response("xlsx"));
    await iesSelfReportService.export(NO_FILTERS, "DETAILED");
    expect(queryOf(download.mock.calls[0][0])).toEqual({ format: "DETAILED" });
  });

  it("explains the row limit in Spanish", () => {
    expect(exportErrorText(new AuthError("The export would hold 10001 self-reports", 400))).toContain("10.000");
    expect(exportErrorText(new Error("network"))).toBe("No se pudo descargar el Excel. Intenta de nuevo.");
  });
});

describe("combinedPage", () => {
  const pending = (count: number) => Array.from({ length: count }, (_, i) => ({
    beneficiaryId: `m${i}`, fullName: "x", documentNumber: "1", iesId: "i", programId: "p", windows: "Junio",
  }));
  /** An API with `total` reports, r0 to r(total - 1). */
  const serve = (total: number) => vi.spyOn(iesSelfReportService, "page").mockImplementation(async (_filters, page) => ({
    data: Array.from({ length: total }, (_, i) => ({
      id: `r${i}`, submittedAt: "", fullName: "x", documentNumber: "1", trend: null, iesName: null, programName: null, windowName: "June",
    })).slice((page - 1) * 20, page * 20),
    meta: { page, limit: 20, total, totalPages: Math.ceil(total / 20), hasNext: page * 20 < total, hasPrev: page > 1 },
  }));

  it.each([[0, 45], [5, 50], [20, 30], [25, 38], [3, 0]])("goes through %i missing and %i submitted once each", async (missing, submitted) => {
    const api = serve(submitted);
    try {
      const seen: string[] = [];
      const pages = Math.ceil((missing + submitted) / 20);
      for (let page = 1; page <= pages; page++) {
        const found = await iesSelfReportService.combinedPage(pending(missing), NO_FILTERS, page);
        const ids = [...found.missing.map(({ beneficiaryId }) => beneficiaryId), ...found.submitted.map(({ id }) => id)];
        expect(ids).toHaveLength(page < pages ? 20 : missing + submitted - 20 * (pages - 1));
        expect(found.submittedTotal).toBe(submitted);
        seen.push(...ids);
      }
      expect(seen).toEqual([...pending(missing).map(({ beneficiaryId }) => beneficiaryId), ...Array.from({ length: submitted }, (_, i) => `r${i}`)]);
    } finally {
      api.mockRestore();
    }
  });
});

describe("missing", () => {
  const now = new Date("2026-12-10T15:00:00.000Z");
  const window = (name: string, month: string) => ({ name, startDate: `2026-${month}-01T05:00:00.000Z`, endDate: `2026-${month}-21T04:59:59.999Z` });
  const period = (id: string, status: AcademicPeriod["status"], selfReportWindows: AcademicPeriod["selfReportWindows"]): AcademicPeriod => ({
    id, code: id, startDate: "", endDate: "", gradeDeadline: "", gradeCutoffWindows: [], selfReportWindows, status, createdAt: "", updatedAt: "",
  });
  const periods = [period("p2", "OPEN", [window("December", "12"), window("September", "09")]), period("p1", "CLOSED", [window("June", "06")])];
  const student = (id: string, fullName: string, documentNumber: string, admissionDate = "2026-01-20") => ({
    id, fullName, documentNumber, email: "", phone: "", originSchool: "", iesId: "ies-1", programId: "prog-1", currentSemester: 1,
    admissionDate, cohortYear: 2026, status: "ACTIVE", statusCause: null, createdAt: "", updatedAt: "",
  });
  const sent = (beneficiaryId: string, windowName: string, periodId = "p2") => ({ ...row, beneficiaryId, windowName, periodId });
  /** Answers by endpoint, two items per page. */
  const serve = (students: unknown[], reports: unknown[]) => request.mockImplementation(async (url) => {
    const list = String(url).includes("/beneficiaries") ? students : reports;
    const page = Number(queryOf(url).page);
    return Response.json({ data: list.slice((page - 1) * 2, page * 2), meta: {
      page, limit: 100, total: list.length, totalPages: Math.ceil(list.length / 2), hasNext: page * 2 < list.length, hasPrev: page > 1,
    } });
  });

  it("lists the windows each student owes, including the one still open", async () => {
    serve(
      [student("a", "Zoe", "10"), student("b", "Luis", "20"), student("c", "Ana", "30"), student("d", "Eva", "40", "2026-10-01")],
      [sent("a", "September"), sent("b", "September"), sent("b", "December"), sent("c", "December", "p1")],
    );
    const missing = await iesSelfReportService.missing({ ...NO_FILTERS, iesId: "ies-1", programId: "prog-1" }, periods, undefined, now);
    const open = "Diciembre (abierta hasta el 20/12/2026)";
    expect(missing.map(({ fullName, windows }) => [fullName, windows])).toEqual([["Ana", `Septiembre, ${open}`], ["Eva", open], ["Zoe", open]]);
    const calls = request.mock.calls.map(([url]) => queryOf(url));
    expect(calls[0]).toEqual({ iesId: "ies-1", programId: "prog-1", status: "ACTIVE", page: "1", limit: "100" });
    expect(calls.at(-1)).toEqual({ dateFrom: "2026-09-01", iesId: "ies-1", programId: "prog-1", page: "2", limit: "100" });
  });

  it("asks for the whole document, as the submitted ones do", async () => {
    serve([student("a", "Zoe", "10"), student("c", "Ana", "100")], []);
    const missing = await iesSelfReportService.missing({ ...NO_FILTERS, documentNumber: " 10 " }, periods, undefined, now);
    expect(missing.map(({ fullName }) => fullName)).toEqual(["Zoe"]);
  });

  it("owes nothing before the first window of an open period begins", async () => {
    expect(await iesSelfReportService.missing(NO_FILTERS, periods, undefined, new Date("2026-08-01T12:00:00Z"))).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });
});

it("never shows the English messages of the backend", () => {
  expect(selfReportErrorText(new ApiError(404, "Not Found"), "x")).toContain("no existe");
  expect(selfReportErrorText(new ApiError(500, "Internal server error"), "Falló")).toBe("Falló");
});
