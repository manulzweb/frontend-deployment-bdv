import { z } from "zod";
import { apiFetch, AuthError } from "~/features/auth/auth";
import type { AcademicPeriod } from "~/modules/periods/types/period.types";
import { displayWindowName, formatDisplayDate, toDateInputValue } from "~/modules/periods/utils/date";
import { studentService } from "~/modules/students/services/studentService";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { fetchAllPages, parsePage } from "~/shared/api/pagination";
import { selfReportTrendSchema } from "../selfReportService";

export const PAGE_SIZE = 20;
/** Length of the document in the backend. */
export const MAX_DOCUMENT = 30;

/** Filters of the screen; an empty text means no filter. Dates are `YYYY-MM-DD`. Only global roles choose an IES. */
export interface SelfReportFilters { dateFrom: string; dateTo: string; documentNumber: string; iesId: string; programId: string }
export const NO_FILTERS: SelfReportFilters = { dateFrom: "", dateTo: "", documentNumber: "", iesId: "", programId: "" };

/** DETAILED carries the answers and is for the administrator only (403 otherwise). */
export type ExportFormat = "SUMMARY" | "DETAILED";

/** Row of `GET /self-reports`. The IES and the program are the current ones of the student. */
const rowSchema = z.object({
  id: z.string().min(1),
  submittedAt: z.string(),
  fullName: z.string(),
  documentNumber: z.string(),
  trend: selfReportTrendSchema.nullable(),
  iesName: z.string().nullable(),
  programName: z.string().nullable(),
  windowName: z.string(),
});
export type IesSelfReport = z.infer<typeof rowSchema>;

const submissionSchema = z.object({ beneficiaryId: z.string(), periodId: z.string(), windowName: z.string() });

/** An active student who owes the self-report of one window or more. */
export interface MissingSelfReport { beneficiaryId: string; fullName: string; documentNumber: string; iesId: string; programId: string; windows: string }

/** Windows of the open periods that already began, oldest first: the closed ones and the one open now. As in the backend, a window needs a name and falls in a report month. */
function startedWindows(periods: AcademicPeriod[], now: Date) {
  return periods.filter(({ status }) => status === "OPEN")
    .flatMap((period) => period.selfReportWindows.flatMap(({ name, startDate, endDate }) => {
      const start = toDateInputValue(startDate);
      const end = toDateInputValue(endDate);
      const reportMonth = /^\d{4}-(03|06|09|12)/.test(start) && start.slice(0, 7) === end.slice(0, 7);
      if (!name || !reportMonth || new Date(startDate) > now) return [];
      const label = displayWindowName(name) + (new Date(endDate) >= now ? ` (abierta hasta el ${formatDisplayDate(endDate)})` : "");
      return [{ key: `${period.id}|${name}`, start, end, label }];
    }))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Shared by the list and the export, so both always ask for the same records. Plain dates are sent as they are:
 * the backend reads them as whole days in Colombia. An operator sends no IES: the backend takes it from the session.
 */
function filterParams(filters: SelfReportFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of ["dateFrom", "dateTo", "documentNumber", "iesId", "programId"] as const) {
    const value = filters[key].trim();
    if (value) params.set(key, value);
  }
  return params;
}

export function filtersError({ dateFrom, dateTo }: SelfReportFilters): string {
  return dateFrom && dateTo && dateFrom > dateTo ? "La fecha inicial no puede ser posterior a la fecha final." : "";
}

/** Spanish text of a failed request; the messages of the backend are in English. */
export function selfReportErrorText(error: unknown, fallback: string): string {
  const status = error instanceof ApiError || error instanceof AuthError ? error.status : null;
  if (status === 403) return "No tienes permiso para consultar los autorreportes.";
  if (status === 404) return "El autorreporte no existe o no está en tu alcance.";
  if (error instanceof ApiError && status === 0) return error.message;
  return fallback;
}

export const iesSelfReportService = {
  async page(filters: SelfReportFilters, page: number, signal?: AbortSignal) {
    const params = filterParams(filters);
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    return parsePage(rowSchema, await httpClient.get<unknown>(`/self-reports?${params}`, { signal }), "autorreportes");
  },

  /**
   * One page of a single list: first the students who did not submit, already loaded, then the submitted reports.
   * The API pages by number, so a page that starts in the middle of one of its pages needs two of them.
   */
  async combinedPage(missing: MissingSelfReport[], filters: SelfReportFilters, page: number, signal?: AbortSignal) {
    const offset = (page - 1) * PAGE_SIZE;
    const pending = missing.slice(offset, offset + PAGE_SIZE);
    const start = Math.max(0, offset - missing.length);
    const skip = start % PAGE_SIZE;
    const first = Math.floor(start / PAGE_SIZE) + 1;
    // Asked for even when the page is full of missing ones: its total is part of the count.
    const { data, meta } = await iesSelfReportService.page(filters, first, signal);
    const next = skip && meta.hasNext ? (await iesSelfReportService.page(filters, first + 1, signal)).data : [];
    return { missing: pending, submitted: [...data, ...next].slice(skip, skip + PAGE_SIZE - pending.length), submittedTotal: meta.total };
  },

  /** XLSX with every record that matches, not only one page. */
  async export(filters: SelfReportFilters, format: ExportFormat = "SUMMARY"): Promise<Blob> {
    const params = filterParams(filters);
    params.set("format", format);
    const response = await apiFetch(`/self-report-exports?${params}`, { cache: "no-store" });
    return response.blob();
  },

  /**
   * Active students without a self-report in a window that already began. The API has no such list, so the students are compared
   * with the submissions since the first of those windows. The dates of the filters are of submission: they do not apply here.
   */
  async missing({ iesId, programId, documentNumber }: SelfReportFilters, periods: AcademicPeriod[], signal?: AbortSignal, now = new Date()): Promise<MissingSelfReport[]> {
    const windows = startedWindows(periods, now);
    if (!windows.length) return [];
    const document = documentNumber.trim();
    const students = await studentService.listAll({ iesId, programId, search: document, status: "ACTIVE" }, signal);
    const submissions = await fetchAllPages("/self-reports", submissionSchema, "autorreportes",
      Object.fromEntries(filterParams({ dateFrom: windows[0].start, dateTo: "", documentNumber, iesId, programId })), signal);
    const sent = new Set(submissions.map((report) => `${report.beneficiaryId}|${report.periodId}|${report.windowName}`));
    return students
      // The search of the backend is partial; the filter asks for the whole document, as in the submitted ones.
      .filter((student) => !document || student.documentNumber === document)
      .flatMap((student) => {
        // A window that ended before the student was admitted is not owed.
        const owed = windows.filter(({ key, end }) => student.admissionDate.slice(0, 10) <= end && !sent.has(`${student.id}|${key}`));
        if (!owed.length) return [];
        const { fullName, iesId, programId } = student;
        return [{ beneficiaryId: student.id, fullName, documentNumber: student.documentNumber, iesId, programId, windows: owed.map(({ label }) => label).join(", ") }];
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "es"));
  },
};

export function exportErrorText(error: unknown): string {
  // The filters are validated before they are applied, so a 400 means more rows than one file may hold.
  if (error instanceof AuthError && error.status === 400) {
    return "Hay demasiados autorreportes para un solo archivo (máximo 10.000). Acota los filtros e intenta de nuevo.";
  }
  if (error instanceof AuthError && error.status === 403) return "No tienes permiso para exportar los autorreportes.";
  return "No se pudo descargar el Excel. Intenta de nuevo.";
}
