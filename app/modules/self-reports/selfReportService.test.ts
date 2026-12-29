import { afterEach, describe, expect, it, vi } from "vitest";
import { selfReportService } from "./selfReportService";

const API = "http://api.test/api/v1";
const fetchOriginal = globalThis.fetch;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const sampleSummary = {
  id: "sr-1",
  submittedAt: "2026-12-20T15:30:00.000Z",
  beneficiaryId: "ben-1",
  fullName: "Valentina Pérez",
  documentNumber: "1094000001",
  trend: "POSITIVE" as const,
  iesId: "ies-1",
  iesName: "Universidad del Norte",
  programId: "prog-1",
  programName: "Ingeniería de Sistemas",
  periodId: "per-1",
  windowName: "SECOND",
  formId: "form-2",
};

afterEach(() => {
  globalThis.fetch = fetchOriginal;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("selfReportService (consulta y exportación BDV-014)", () => {
  it("envía filtros completos de consulta en GET /self-reports", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const urls: string[] = [];
    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      urls.push(url.replace(API, ""));
      return json(200, {
        data: [sampleSummary],
        meta: { page: 2, limit: 20, total: 25, totalPages: 2, hasNext: false, hasPrev: true },
      });
    }) as typeof fetch;

    const page = await selfReportService.list({
      page: 2,
      limit: 20,
      dateFrom: "2026-12-01",
      dateTo: "2026-12-31",
      documentNumber: " 1094000001 ",
      iesId: "ies-1",
      programId: "prog-1",
    });

    expect(urls).toEqual([
      "/self-reports?page=2&limit=20&dateFrom=2026-12-01&dateTo=2026-12-31&documentNumber=1094000001&iesId=ies-1&programId=prog-1",
    ]);
    expect(page.data[0].fullName).toBe("Valentina Pérez");
    expect(page.meta.hasPrev).toBe(true);
  });

  it("parsea GET /self-reports/:id con respuestas para ADMIN y con null para SUPERVISOR/OPERADOR", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const responses = [
      {
        ...sampleSummary,
        legacyAnswers: false,
        form: {
          id: "form-2",
          version: 2,
          questions: [
            {
              id: "q-1",
              code: "Q1",
              text: "¿Cómo te has sentido?",
              responseType: "FREQUENCY",
              required: true,
              scored: true,
              conditionOptionId: null,
              options: [{ id: "opt-1", label: "Siempre", value: "ALWAYS", score: 4 }],
            },
          ],
        },
        answers: [{ questionId: "q-1", optionId: "opt-1", answerText: null }],
      },
      {
        ...sampleSummary,
        legacyAnswers: false,
        form: null,
        answers: null,
      },
    ];

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      if (url === `${API}/self-reports/sr-1`) return json(200, responses.shift());
      return json(404, {});
    }) as typeof fetch;

    const adminDetail = await selfReportService.getById("sr-1");
    expect(adminDetail.form?.questions[0].options[0].score).toBe(4);
    expect(adminDetail.answers).toHaveLength(1);

    const staffDetail = await selfReportService.getById("sr-1");
    expect(staffDetail.form).toBeNull();
    expect(staffDetail.answers).toBeNull();
  });

  it("descarga archivo binario XLSX en GET /self-report-exports con format SUMMARY o DETAILED", async () => {
    vi.stubEnv("VITE_API_URL", "http://api.test");
    const urls: string[] = [];
    const click = vi.fn();
    const fakeAnchor = { href: "", download: "", style: { display: "" }, click };
    vi.stubGlobal("document", {
      createElement: () => fakeAnchor,
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:xlsx-mock");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    globalThis.fetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url === `${API}/auth/refresh`) return json(200, { token: "jwt-1" });
      urls.push(url.replace(API, ""));
      return new Response(new Blob(["PK"], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), {
        status: 200,
        headers: { "Content-Disposition": 'attachment; filename="self-reports.xlsx"' },
      });
    }) as typeof fetch;

    const file1 = await selfReportService.exportExcel({
      dateFrom: "2026-12-01",
      iesId: "ies-1",
      format: "SUMMARY",
    });
    const file2 = await selfReportService.exportExcel({
      documentNumber: "1094000001",
      format: "DETAILED",
    });

    expect(urls).toEqual([
      "/self-report-exports?dateFrom=2026-12-01&iesId=ies-1&format=SUMMARY",
      "/self-report-exports?documentNumber=1094000001&format=DETAILED",
    ]);
    expect(file1).toBe("self-reports.xlsx");
    expect(file2).toBe("self-reports.xlsx");
    expect(click).toHaveBeenCalledTimes(2);
  });
});
