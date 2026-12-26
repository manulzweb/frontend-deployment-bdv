import { afterEach, expect, it, vi } from "vitest";
import { fetchAutenticado } from "~/features/auth/auth";
import { reportService, reportStatus, type Report } from "./reportService";

vi.mock("~/features/auth/auth", () => ({
  apiBaseUrl: () => "http://api.test/api/v1", fetchAutenticado: vi.fn(), AuthError: Error,
}));
const request = vi.mocked(fetchAutenticado);
afterEach(() => { request.mockReset(); });

const report: Report = {
  id: "r1", status: "READY", filters: { reportType: "RISK", cohortYear: 2025 },
  rowCount: 120, createdAt: "2026-12-21T14:00:00Z", finishedAt: "2026-12-21T14:05:00Z",
};

it("conserva los filtros, los entregados y los fallidos", async () => {
  request.mockResolvedValueOnce(Response.json({
    data: [{ ...report, status: "DELIVERED" }, { ...report, id: "r2", status: "FAILED", rowCount: null }],
    meta: { page: 1, limit: 10, total: 2, totalPages: 1, hasPrev: false, hasNext: false },
  }));
  const { data } = await reportService.list(1, new AbortController().signal);
  expect(data.map(row => row.status)).toEqual(["DELIVERED", "FAILED"]);
  request.mockResolvedValueOnce(Response.json({ ...report, status: "PENDING" }, { status: 201 }));
  await reportService.create(data[0].filters);
  expect(request.mock.calls[1][1]).toMatchObject({ method: "POST", body: JSON.stringify(report.filters) });
});

it.each([
  [410, "Report already downloaded.", "DELIVERED"],
  [410, "Report file is no longer available.", "MISSING"],
  [404, "Not Found", "NOT_FOUND"],
  [409, "Report unavailable.", "UNAVAILABLE"],
] as const)("distingue %i %s", async (status, message, result) => {
  request.mockResolvedValueOnce(Response.json({ message }, { status }));
  expect(await reportService.download("r/1")).toBe(result);
  expect(request.mock.calls[0][0]).toBe("http://api.test/api/v1/report-exports/r%2F1/file");
});

it("solo considera entregado el archivo después de recibir el cuerpo completo", async () => {
  const interrupted = new ReadableStream({ start(controller) { controller.error(new Error("interrumpido")); } });
  request.mockResolvedValueOnce(new Response(interrupted)).mockResolvedValueOnce(new Response("xlsx"));
  await expect(reportService.download("r1")).rejects.toThrow("interrumpido");
  expect(await reportService.download("r1")).toBeInstanceOf(Blob);
  expect(reportStatus(report, Date.parse("2026-12-22T14:04:59Z"))).toBe("READY");
  expect(reportStatus(report, Date.parse("2026-12-22T14:05:00Z"))).toBe("EXPIRED");
});
