import { z } from "zod";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { parsePage } from "~/shared/api/pagination";
import type {
  AdjustEvaluationPayload,
  CreateExceptionPayload,
  EvaluatePromotionsPayload,
  ExecutePromotionsPayload,
  ImprovementPlan,
  PromotionEvaluationItem,
  PromotionEvaluationQuery,
  PromotionEvaluationRunResult,
  PromotionExceptionItem,
  PromotionExceptionQuery,
  PromotionExecutionResult,
  PromotionHistoryQuery,
  PromotionItem,
} from "../types/promotion.types";

const EVALUATIONS_ENDPOINT = "/promotion-evaluations";
const EXCEPTIONS_ENDPOINT = "/promotion-exceptions";
const PROMOTIONS_ENDPOINT = "/promotions";

const evaluatedRuleSchema = z.object({
  ruleId: z.string().nullable(),
  indicator: z.string(),
  operator: z.string(),
  expectedValue: z.union([z.number(), z.string(), z.boolean()]),
  actualValue: z.union([z.number(), z.string(), z.boolean()]).nullable(),
  blocking: z.boolean(),
  passed: z.boolean(),
  source: z.enum(["MODEL", "GLOBAL", "FALLBACK", "TRACKING_CLOSURE"]),
  message: z.string().optional(),
});

const classificationSchema = z.enum(["ELIGIBLE", "NOT_ELIGIBLE", "REQUIRES_DECISION"]);
const exceptionStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);
const promotionResultSchema = z.enum(["PROMOTED", "NOT_PROMOTED", "EXCEPTION_APPROVED"]);

const evaluationItemSchema = z.object({
  id: z.string().min(1),
  iesId: z.string(),
  iesName: z.string(),
  beneficiaryId: z.string(),
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  beneficiaryStatus: z.string(),
  programId: z.string(),
  programName: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  trackingRecordId: z.string().nullable(),
  trackingStatus: z.enum(["OPEN", "CLOSURE_REQUESTED", "CORRECTION_PENDING", "CLOSED"]).nullable(),
  currentSemester: z.number().int(),
  programDurationSemesters: z.number().int(),
  willGraduateIfPromoted: z.boolean(),
  finalGrade: z.number().nullable(),
  normalizedGrade: z.number().nullable(),
  academicStatus: z.enum(["PASSED", "FAILED", "AT_RISK"]).nullable(),
  failedSubjects: z.number().int().nullable(),
  attendancePct: z.number().nullable(),
  englishPassed: z.boolean().nullable(),
  selfReportSubmitted: z.boolean(),
  computedClassification: classificationSchema,
  effectiveClassification: classificationSchema,
  evaluatedRules: z.array(evaluatedRuleSchema),
  manualAdjustmentReason: z.string().nullable(),
  adjustedById: z.string().nullable(),
  adjustedByName: z.string().nullable(),
  adjustedAt: z.string().nullable(),
  evaluatedAt: z.string(),
  updatedAt: z.string(),
  exceptionRequest: z
    .object({
      id: z.string(),
      status: exceptionStatusSchema,
      reason: z.string(),
      requestedById: z.string(),
      requestedAt: z.string(),
      reviewedById: z.string().nullable(),
      reviewedAt: z.string().nullable(),
      reviewComment: z.string().nullable(),
    })
    .nullable(),
  promotion: z
    .object({
      id: z.string(),
      result: promotionResultSchema,
      previousSemester: z.number().int(),
      newSemester: z.number().int(),
      notes: z.string().nullable(),
      registeredById: z.string(),
      approvedById: z.string().nullable(),
      createdAt: z.string(),
    })
    .nullable(),
});

const evaluationRunSchema = z.object({
  periodId: z.string(),
  iesId: z.string().nullable(),
  evaluatedCount: z.number().int(),
  skippedExecutedCount: z.number().int(),
  eligibleCount: z.number().int(),
  notEligibleCount: z.number().int(),
  requiresDecisionCount: z.number().int(),
  evaluations: z.array(evaluationItemSchema),
});

const exceptionItemSchema = z.object({
  id: z.string().min(1),
  iesId: z.string(),
  iesName: z.string(),
  evaluationId: z.string(),
  beneficiaryId: z.string(),
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  programId: z.string(),
  programName: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  currentSemester: z.number().int(),
  programDurationSemesters: z.number().int(),
  computedClassification: classificationSchema,
  effectiveClassification: classificationSchema,
  reason: z.string(),
  status: exceptionStatusSchema,
  requestedById: z.string(),
  requestedByName: z.string().nullable(),
  requestedAt: z.string(),
  reviewedById: z.string().nullable(),
  reviewedByName: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewComment: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const promotionItemSchema = z.object({
  id: z.string().min(1),
  iesId: z.string(),
  iesName: z.string(),
  beneficiaryId: z.string(),
  beneficiaryName: z.string(),
  documentNumber: z.string(),
  beneficiaryStatus: z.string(),
  programId: z.string(),
  programName: z.string(),
  periodId: z.string(),
  periodCode: z.string(),
  trackingRecordId: z.string().nullable(),
  previousSemester: z.number().int(),
  newSemester: z.number().int(),
  result: promotionResultSchema,
  graduated: z.boolean(),
  evaluatedRules: z.array(evaluatedRuleSchema),
  notes: z.string().nullable(),
  registeredById: z.string(),
  registeredByName: z.string().nullable(),
  approvedById: z.string().nullable(),
  approvedByName: z.string().nullable(),
  createdAt: z.string(),
});

const executionResultSchema = z.object({
  periodId: z.string(),
  iesId: z.string().nullable(),
  targetPeriodId: z.string().nullable(),
  executedCount: z.number().int(),
  promotedCount: z.number().int(),
  notPromotedCount: z.number().int(),
  exceptionApprovedCount: z.number().int(),
  graduatedCount: z.number().int(),
  nextTrackingRecordsCreatedCount: z.number().int(),
  skippedAlreadyPromotedCount: z.number().int(),
  skippedPendingTrackingCount: z.number().int().optional(),
  promotions: z.array(promotionItemSchema),
});

const improvementPlanSchema = z.object({
  id: z.string().min(1),
  beneficiaryId: z.string().min(1),
  periodId: z.string().min(1),
  semester: z.number().int().positive(),
  status: z.string(),
  description: z.string(),
  assigneeId: z.string(),
  alertId: z.string(),
});

function buildQueryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === "") continue;
    params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const promotionService = {
  async evaluate(payload: EvaluatePromotionsPayload): Promise<PromotionEvaluationRunResult> {
    const body = await httpClient.post<unknown>(EVALUATIONS_ENDPOINT, payload);
    return evaluationRunSchema.parse(body);
  },

  async listEvaluations(query: PromotionEvaluationQuery = {}, signal?: AbortSignal) {
    const body = await httpClient.get<unknown>(
      `${EVALUATIONS_ENDPOINT}${buildQueryString(query)}`,
      { signal },
    );
    return parsePage(evaluationItemSchema, body, "evaluaciones de promoción");
  },

  async getEvaluationById(id: string, signal?: AbortSignal): Promise<PromotionEvaluationItem> {
    const body = await httpClient.get<unknown>(
      `${EVALUATIONS_ENDPOINT}/${encodeURIComponent(id)}`,
      { signal },
    );
    return evaluationItemSchema.parse(body);
  },

  async adjustEvaluation(
    id: string,
    payload: AdjustEvaluationPayload,
  ): Promise<PromotionEvaluationItem> {
    const body = await httpClient.patch<unknown>(
      `${EVALUATIONS_ENDPOINT}/${encodeURIComponent(id)}/adjustment`,
      payload,
    );
    return evaluationItemSchema.parse(body);
  },

  async requestException(payload: CreateExceptionPayload): Promise<PromotionExceptionItem> {
    const body = await httpClient.post<unknown>(EXCEPTIONS_ENDPOINT, payload);
    return exceptionItemSchema.parse(body);
  },

  async listExceptions(query: PromotionExceptionQuery = {}, signal?: AbortSignal) {
    const body = await httpClient.get<unknown>(
      `${EXCEPTIONS_ENDPOINT}${buildQueryString(query)}`,
      { signal },
    );
    return parsePage(exceptionItemSchema, body, "solicitudes de excepción");
  },

  async approveException(id: string, comment?: string): Promise<PromotionExceptionItem> {
    const payload = comment?.trim() ? { comment: comment.trim() } : {};
    const body = await httpClient.post<unknown>(
      `${EXCEPTIONS_ENDPOINT}/${encodeURIComponent(id)}/approve`,
      payload,
    );
    return exceptionItemSchema.parse(body);
  },

  async rejectException(id: string, reason: string): Promise<PromotionExceptionItem> {
    const body = await httpClient.post<unknown>(
      `${EXCEPTIONS_ENDPOINT}/${encodeURIComponent(id)}/reject`,
      { reason: reason.trim() },
    );
    return exceptionItemSchema.parse(body);
  },

  async execute(payload: ExecutePromotionsPayload): Promise<PromotionExecutionResult> {
    const body = await httpClient.post<unknown>(`${PROMOTIONS_ENDPOINT}/execute`, payload);
    return executionResultSchema.parse(body);
  },

  async listHistory(query: PromotionHistoryQuery = {}, signal?: AbortSignal) {
    const body = await httpClient.get<unknown>(
      `${PROMOTIONS_ENDPOINT}${buildQueryString(query)}`,
      { signal },
    );
    return parsePage(promotionItemSchema, body, "historial de promociones");
  },

  async getPromotionById(id: string, signal?: AbortSignal): Promise<PromotionItem> {
    const body = await httpClient.get<unknown>(
      `${PROMOTIONS_ENDPOINT}/${encodeURIComponent(id)}`,
      { signal },
    );
    return promotionItemSchema.parse(body);
  },

  /** Reads the improvement plan of a non-promoted execution (`GET /promotions/:id/improvement-plan`), or `null` on 404. */
  async getImprovementPlan(
    promotionId: string,
    signal?: AbortSignal,
  ): Promise<ImprovementPlan | null> {
    try {
      const body = await httpClient.get<unknown>(
        `${PROMOTIONS_ENDPOINT}/${encodeURIComponent(promotionId)}/improvement-plan`,
        { signal },
      );
      return improvementPlanSchema.parse(body);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return null;
      }
      throw error;
    }
  },
};
