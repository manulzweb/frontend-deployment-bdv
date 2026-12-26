import { z } from "zod";
import { apiBaseUrl, fetchAutenticado } from "~/features/auth/auth";
import { httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";

const endpoint = "/report-exports";
export const reportTypes = {
  COMPLIANCE: "Cumplimiento", GRADES: "Calificaciones", RISK: "Riesgo", CONDONATION_PLANS: "Planes de condonación",
};
const filters = z.object({
  reportType: z.enum(["COMPLIANCE", "GRADES", "RISK", "CONDONATION_PLANS"]),
  periodId: z.string().optional(), iesId: z.string().optional(), beneficiaryId: z.string().optional(),
  programId: z.string().optional(), cohortYear: z.number().int().min(1900).max(9999).optional(),
  sex: z.enum(["FEMALE", "MALE", "OTHER", "NOT_REPORTED"]).optional(),
});
const reportSchema = z.object({
  id: z.string().min(1), filters, rowCount: z.number().nullable(), createdAt: z.string(), finishedAt: z.string().nullable(),
  status: z.enum(["PENDING", "RUNNING", "READY", "DELIVERED", "FAILED", "EXPIRED"]),
});
export type Report = z.infer<typeof reportSchema>;
export type ReportFilters = Report["filters"];

export function reportStatus(report: Report, now = Date.now()) {
  if (report.status === "READY" && report.finishedAt && now >= Date.parse(report.finishedAt) + 86400000) return "EXPIRED";
  return report.status;
}

export const reportService = {
  async list(page: number, signal: AbortSignal) {
    const body = await httpClient.get(`${endpoint}?page=${page}&limit=10`, { signal, cache: "no-store" });
    return parsePage(reportSchema, body, "reportes");
  },
  async create(input: ReportFilters) {
    return reportSchema.parse(await httpClient.post(endpoint, filters.parse(input)));
  },
  async download(id: string) {
    const response = await fetchAutenticado(`${apiBaseUrl()}${endpoint}/${encodeURIComponent(id)}/file`, { cache: "no-store" });
    if (response.status === 410) {
      const body = await response.json().catch(() => null);
      return body?.message === "Report already downloaded." ? "DELIVERED" : "MISSING";
    }
    if (response.status === 404) return "NOT_FOUND";
    if (response.status === 409) return "UNAVAILABLE";
    if (!response.ok) throw new Error("No se pudo descargar el reporte.");
    return response.blob();
  },
};
