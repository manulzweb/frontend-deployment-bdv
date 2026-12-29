import { z } from "zod";
import { httpClient } from "~/shared/api/httpClient";

const selfReportTrendSchema = z.enum([
  "VERY_POSITIVE",
  "POSITIVE",
  "NEUTRAL",
  "ON_ALERT",
]);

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

/** `form` and `answers` are null for who may not see them; `legacyAnswers` marks the old format, not itemized. */
const selfReportDetailSchema = selfReportListItemSchema.extend({
  legacyAnswers: z.boolean(),
  form: formSchema.nullable(),
  answers: z.array(z.object({
    questionId: z.string(),
    optionId: z.string().nullable(),
    answerText: z.string().nullable(),
  })).nullable(),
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

  async getById(id: string, signal?: AbortSignal): Promise<SelfReportDetail> {
    return selfReportDetailSchema.parse(await httpClient.get<unknown>(`/self-reports/${encodeURIComponent(id)}`, { signal }));
  },

  async submit(payload: { formId: string; answers: SubmitSelfReportAnswer[] }) {
    const body = await httpClient.post<unknown>("/self-reports", payload);
    return selfReportListItemSchema.parse(body);
  },
};
