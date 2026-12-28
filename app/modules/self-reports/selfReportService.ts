import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";

export const selfReportTrendSchema = z.enum([
  "VERY_POSITIVE",
  "POSITIVE",
  "NEUTRAL",
  "ON_ALERT",
]);
export type SelfReportTrend = z.infer<typeof selfReportTrendSchema>;

export const TREND_META: Record<
  SelfReportTrend,
  { label: string; tone: "green" | "mint" | "yellow" | "red"; description: string }
> = {
  VERY_POSITIVE: {
    label: "Muy positiva",
    tone: "green",
    description: "Tu autorreporte refleja una experiencia muy favorable en este periodo.",
  },
  POSITIVE: {
    label: "Positiva",
    tone: "mint",
    description: "Tu autorreporte refleja un buen avance y bienestar en este periodo.",
  },
  NEUTRAL: {
    label: "Neutral",
    tone: "yellow",
    description: "Hay aspectos estables y otros por reforzar. Mantente atento al acompañamiento.",
  },
  ON_ALERT: {
    label: "En alerta",
    tone: "red",
    description: "Identificamos señales que merecen acompañamiento cercano de tu institución.",
  },
};

const questionOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
});

const questionSchema = z.object({
  id: z.string(),
  code: z.string(),
  text: z.string(),
  responseType: z.enum(["FREQUENCY", "INTENSITY", "BINARY", "OPEN_TEXT"]),
  required: z.boolean(),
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
});
export type SelfReportSummary = z.infer<typeof selfReportListItemSchema>;

const listResponseSchema = z.object({
  data: z.array(selfReportListItemSchema),
  meta: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});

export interface SubmitSelfReportAnswer {
  questionId: string;
  optionId?: string;
  text?: string;
}

export const selfReportService = {
  async getAvailability(signal?: AbortSignal): Promise<SelfReportAvailability> {
    const body = await httpClient.get<unknown>("/self-report-availability", { signal });
    return availabilitySchema.parse(body);
  },

  async list(page = 1, limit = 20, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    const body = await httpClient.get<unknown>(`/self-reports?${params}`, { signal });
    return listResponseSchema.parse(body);
  },

  async submit(payload: { formId: string; answers: SubmitSelfReportAnswer[] }) {
    const body = await httpClient.post<unknown>("/self-reports", payload);
    return selfReportListItemSchema.parse(body);
  },
};
