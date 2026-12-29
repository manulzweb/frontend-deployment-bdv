import { z } from "zod";
import { apiFetch } from "~/features/auth/auth";
import { filenameFromDisposition } from "~/modules/evidences/services/evidenceReviewService";
import { httpClient } from "~/shared/api/httpClient";
import { pageMetaSchema } from "~/shared/api/pagination";

export const selfReportTrendSchema = z.enum([
  "VERY_POSITIVE",
  "POSITIVE",
  "NEUTRAL",
  "ON_ALERT",
]);
export type SelfReportTrend = z.infer<typeof selfReportTrendSchema>;

export const SELF_REPORT_EXPORT_FORMATS = ["SUMMARY", "DETAILED"] as const;
export type SelfReportExportFormat = (typeof SELF_REPORT_EXPORT_FORMATS)[number];

const questionOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
  score: z.number().nullable().optional(),
});

const questionSchema = z.object({
  id: z.string(),
  code: z.string(),
  text: z.string(),
  responseType: z.enum(["FREQUENCY", "INTENSITY", "BINARY", "OPEN_TEXT"]),
  required: z.boolean(),
  scored: z.boolean().optional(),
  conditionOptionId: z.string().nullable(),
  options: z.array(questionOptionSchema),
});
export type SelfReportQuestion = z.infer<typeof questionSchema>;

const windowSchema = z.object({
  periodId: z.string(),
  windowName: z.string(),
  startDate: z.string(),
  endDate: z.string(),
});

const formSchema = z.object({
  id: z.string(),
  version: z.number().int(),
  questions: z.array(questionSchema),
});

const submissionSummarySchema = z.object({
  id: z.string(),
  trend: selfReportTrendSchema.nullable(),
  submittedAt: z.string(),
});

export const availabilitySchema = z.object({
  status: z.enum([
    "AVAILABLE",
    "NO_OPEN_WINDOW",
    "ALREADY_SUBMITTED",
    "NOT_ELIGIBLE",
    "FORM_NOT_READY",
  ]),
  window: windowSchema.nullable(),
  form: formSchema.nullable(),
  submission: submissionSummarySchema.nullable(),
});
export type SelfReportAvailability = z.infer<typeof availabilitySchema>;

const selfReportListItemSchema = z.object({
  id: z.string(),
  periodId: z.string().optional(),
  windowName: z.string(),
  formId: z.string().optional(),
  trend: selfReportTrendSchema.nullable(),
  submittedAt: z.string(),
  beneficiaryId: z.string().optional(),
  fullName: z.string().optional(),
  documentNumber: z.string().optional(),
  iesId: z.string().optional(),
  iesName: z.string().nullable().optional(),
  programId: z.string().optional(),
  programName: z.string().nullable().optional(),
});
export type SelfReportSummary = z.infer<typeof selfReportListItemSchema>;

const answerSchema = z.object({
  questionId: z.string(),
  optionId: z.string().nullable(),
  answerText: z.string().nullable(),
});
export type SelfReportAnswer = z.infer<typeof answerSchema>;

export const selfReportDetailSchema = selfReportListItemSchema.extend({
  legacyAnswers: z.boolean(),
  form: formSchema.nullable(),
  answers: z.array(answerSchema).nullable(),
});
export type SelfReportDetail = z.infer<typeof selfReportDetailSchema>;

/** Each question the student saw with the answer sent; conditional questions that never appeared are left out. */
export function answeredQuestions({ form, answers }: Pick<SelfReportDetail, "form" | "answers">) {
  const byQuestion = new Map((answers ?? []).map((answer) => [answer.questionId, answer]));
  const chosen = new Set((answers ?? []).map((answer) => answer.optionId));
  return (form?.questions ?? []).flatMap((question) => {
    const answer = byQuestion.get(question.id);
    if (!answer && question.conditionOptionId && !chosen.has(question.conditionOptionId)) return [];
    const option = question.options.find((item) => item.id === answer?.optionId);
    return [{ id: question.id, text: question.text, answer: option?.label ?? (answer?.answerText?.trim() || "Sin respuesta") }];
  });
}

const listResponseSchema = z.object({
  data: z.array(selfReportListItemSchema),
  meta: pageMetaSchema.partial({ totalPages: true, hasNext: true, hasPrev: true }).transform((m) => {
    const totalPages = m.totalPages ?? Math.max(1, Math.ceil(m.total / Math.max(1, m.limit)));
    return {
      page: m.page,
      limit: m.limit,
      total: m.total,
      totalPages,
      hasNext: m.hasNext ?? m.page < totalPages,
      hasPrev: m.hasPrev ?? m.page > 1,
    };
  }),
});

export interface SubmitSelfReportAnswer {
  questionId: string;
  optionId?: string;
  text?: string;
}

export interface SelfReportFilters {
  dateFrom?: string;
  dateTo?: string;
  documentNumber?: string;
  iesId?: string;
  programId?: string;
}

export interface SelfReportListQuery extends SelfReportFilters {
  page?: number;
  limit?: number;
}

export interface SelfReportExportQuery extends SelfReportFilters {
  format?: SelfReportExportFormat;
}

function appendFilters(params: URLSearchParams, filters: SelfReportFilters): void {
  for (const key of ["dateFrom", "dateTo", "documentNumber", "iesId", "programId"] as const) {
    const value = filters[key]?.trim();
    if (value) params.set(key, value);
  }
}

function triggerXlsxDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function listImpl(
  pageOrQuery: number | SelfReportListQuery = 1,
  limitOrSignal?: number | AbortSignal,
  maybeSignal?: AbortSignal,
) {
  const query: SelfReportListQuery =
    typeof pageOrQuery === "number"
      ? { page: pageOrQuery, limit: typeof limitOrSignal === "number" ? limitOrSignal : 20 }
      : pageOrQuery;
  const signal =
    typeof pageOrQuery === "number"
      ? maybeSignal
      : limitOrSignal instanceof AbortSignal
        ? limitOrSignal
        : maybeSignal;

  const params = new URLSearchParams({
    page: String(query.page ?? 1),
    limit: String(query.limit ?? 20),
  });
  appendFilters(params, query);

  const body = await httpClient.get<unknown>(`/self-reports?${params}`, { signal });
  return listResponseSchema.parse(body);
}

export const selfReportService = {
  async getAvailability(signal?: AbortSignal): Promise<SelfReportAvailability> {
    const body = await httpClient.get<unknown>("/self-report-availability", { signal });
    return availabilitySchema.parse(body);
  },

  list: listImpl as {
    (page?: number, limit?: number, signal?: AbortSignal): Promise<z.output<typeof listResponseSchema>>;
    (query: SelfReportListQuery, signal?: AbortSignal): Promise<z.output<typeof listResponseSchema>>;
  },

  async getById(id: string, signal?: AbortSignal): Promise<SelfReportDetail> {
    const body = await httpClient.get<unknown>(`/self-reports/${encodeURIComponent(id)}`, { signal });
    return selfReportDetailSchema.parse(body);
  },

  async submit(payload: { formId: string; answers: SubmitSelfReportAnswer[] }) {
    const body = await httpClient.post<unknown>("/self-reports", payload);
    return selfReportListItemSchema.parse(body);
  },

  /** Synchronous XLSX export (`GET /api/v1/self-report-exports`). DETAILED is Admin-only. */
  async exportExcel(query: SelfReportExportQuery = {}): Promise<string> {
    const params = new URLSearchParams();
    appendFilters(params, query);
    if (query.format) params.set("format", query.format);
    const qs = params.toString();
    const response = await apiFetch(`/self-report-exports${qs ? `?${qs}` : ""}`, {
      method: "GET",
      cache: "no-store",
    });
    const fileName = filenameFromDisposition(
      response.headers.get("Content-Disposition"),
      "self-reports.xlsx",
    );
    const blob = await response.blob();
    triggerXlsxDownload(blob, fileName);
    return fileName;
  },
};
