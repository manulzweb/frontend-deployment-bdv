export type PromotionAcademicStatus = "PASSED" | "FAILED" | "AT_RISK";

export type PromotionTrackingStatus =
  | "OPEN"
  | "CLOSURE_REQUESTED"
  | "CORRECTION_PENDING"
  | "CLOSED";

export type PromotionClassification = "ELIGIBLE" | "NOT_ELIGIBLE" | "REQUIRES_DECISION";

export type PromotionExceptionStatus = "PENDING" | "APPROVED" | "REJECTED";

export type PromotionResult = "PROMOTED" | "NOT_PROMOTED" | "EXCEPTION_APPROVED";

export type PromotionRuleSource = "MODEL" | "GLOBAL" | "FALLBACK" | "TRACKING_CLOSURE";

export interface EvaluatedPromotionRule {
  ruleId: string | null;
  indicator: string;
  operator: string;
  expectedValue: number | string | boolean;
  actualValue: number | string | boolean | null;
  blocking: boolean;
  passed: boolean;
  source: PromotionRuleSource;
  message?: string;
}

export interface PromotionExceptionSummary {
  id: string;
  status: PromotionExceptionStatus;
  reason: string;
  requestedById: string;
  requestedAt: string;
  reviewedById: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
}

export interface PromotionSummary {
  id: string;
  result: PromotionResult;
  previousSemester: number;
  newSemester: number;
  notes: string | null;
  registeredById: string;
  approvedById: string | null;
  createdAt: string;
}

export interface PromotionEvaluationItem {
  id: string;
  iesId: string;
  iesName: string;
  beneficiaryId: string;
  beneficiaryName: string;
  documentNumber: string;
  beneficiaryStatus: string;
  programId: string;
  programName: string;
  periodId: string;
  periodCode: string;
  trackingRecordId: string | null;
  trackingStatus: PromotionTrackingStatus | null;
  currentSemester: number;
  programDurationSemesters: number;
  willGraduateIfPromoted: boolean;
  finalGrade: number | null;
  normalizedGrade: number | null;
  academicStatus: PromotionAcademicStatus | null;
  failedSubjects: number | null;
  attendancePct: number | null;
  englishPassed: boolean | null;
  selfReportSubmitted: boolean;
  computedClassification: PromotionClassification;
  effectiveClassification: PromotionClassification;
  evaluatedRules: EvaluatedPromotionRule[];
  manualAdjustmentReason: string | null;
  adjustedById: string | null;
  adjustedByName: string | null;
  adjustedAt: string | null;
  evaluatedAt: string;
  updatedAt: string;
  exceptionRequest: PromotionExceptionSummary | null;
  promotion: PromotionSummary | null;
}

export interface PromotionEvaluationRunResult {
  periodId: string;
  iesId: string | null;
  evaluatedCount: number;
  skippedExecutedCount: number;
  eligibleCount: number;
  notEligibleCount: number;
  requiresDecisionCount: number;
  evaluations: PromotionEvaluationItem[];
}

export interface PromotionExceptionItem {
  id: string;
  iesId: string;
  iesName: string;
  evaluationId: string;
  beneficiaryId: string;
  beneficiaryName: string;
  documentNumber: string;
  programId: string;
  programName: string;
  periodId: string;
  periodCode: string;
  currentSemester: number;
  programDurationSemesters: number;
  computedClassification: PromotionClassification;
  effectiveClassification: PromotionClassification;
  reason: string;
  status: PromotionExceptionStatus;
  requestedById: string;
  requestedByName: string | null;
  requestedAt: string;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewComment: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionItem {
  id: string;
  iesId: string;
  iesName: string;
  beneficiaryId: string;
  beneficiaryName: string;
  documentNumber: string;
  beneficiaryStatus: string;
  programId: string;
  programName: string;
  periodId: string;
  periodCode: string;
  trackingRecordId: string | null;
  previousSemester: number;
  newSemester: number;
  result: PromotionResult;
  graduated: boolean;
  evaluatedRules: EvaluatedPromotionRule[];
  notes: string | null;
  registeredById: string;
  registeredByName: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  createdAt: string;
}

export interface PromotionExecutionResult {
  periodId: string;
  iesId: string | null;
  targetPeriodId: string | null;
  executedCount: number;
  promotedCount: number;
  notPromotedCount: number;
  exceptionApprovedCount: number;
  graduatedCount: number;
  nextTrackingRecordsCreatedCount: number;
  skippedAlreadyPromotedCount: number;
  skippedPendingTrackingCount?: number;
  promotions: PromotionItem[];
}

/** Matches `improvementSchema` in `bdv-backend/app/src/modules/promotions/schemas/improvement.schema.ts`. */
export interface ImprovementPlan {
  id: string;
  beneficiaryId: string;
  periodId: string;
  semester: number;
  status: string;
  description: string;
  assigneeId: string;
  alertId: string;
}

export interface PromotionEvaluationQuery {
  page?: number;
  limit?: number;
  iesId?: string;
  periodId?: string;
  programId?: string;
  beneficiaryId?: string;
  classification?: PromotionClassification;
  exceptionStatus?: PromotionExceptionStatus;
  pendingExecutionOnly?: boolean;
  search?: string;
}

export interface PromotionExceptionQuery {
  page?: number;
  limit?: number;
  iesId?: string;
  periodId?: string;
  beneficiaryId?: string;
  status?: PromotionExceptionStatus;
  search?: string;
}

export interface PromotionHistoryQuery {
  page?: number;
  limit?: number;
  iesId?: string;
  periodId?: string;
  programId?: string;
  beneficiaryId?: string;
  result?: PromotionResult;
  search?: string;
}

export interface EvaluatePromotionsPayload {
  periodId: string;
  iesId?: string;
  beneficiaryIds?: string[];
}

export interface AdjustEvaluationPayload {
  classification: PromotionClassification;
  reason: string;
}

export interface CreateExceptionPayload {
  evaluationId: string;
  reason: string;
}

export interface ExecutePromotionDecisionPayload {
  beneficiaryId: string;
  decision: "PROMOTE" | "NOT_PROMOTE";
  notes?: string;
}

export interface ExecutePromotionsPayload {
  periodId: string;
  iesId?: string;
  targetPeriodId?: string;
  beneficiaryIds?: string[];
  decisions?: ExecutePromotionDecisionPayload[];
  notes?: string;
}
