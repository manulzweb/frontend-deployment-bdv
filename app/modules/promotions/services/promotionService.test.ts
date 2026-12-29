import { beforeEach, describe, expect, it, vi } from "vitest";

const { MockApiError } = vi.hoisted(() => ({
  MockApiError: class extends Error {
    status: number;
    constructor(status = 400, message = "Error") {
      super(message);
      this.status = status;
    }
  },
}));

vi.mock("~/shared/api/httpClient", () => ({
  ApiError: MockApiError,
  sanitizeApiMessage: (s: string) => s,
  httpClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

import { httpClient } from "~/shared/api/httpClient";
import { promotionService } from "./promotionService";

const getMock = vi.mocked(httpClient.get);
const postMock = vi.mocked(httpClient.post);
const patchMock = vi.mocked(httpClient.patch);

const sampleEvaluation = {
  id: "eval-1",
  iesId: "ies-1",
  iesName: "IES Atlantico",
  beneficiaryId: "ben-1",
  beneficiaryName: "Ana Gomez",
  documentNumber: "1001001",
  beneficiaryStatus: "ACTIVE",
  programId: "prog-1",
  programName: "Ingenieria",
  periodId: "per-1",
  periodCode: "2027-1",
  trackingRecordId: "tr-1",
  trackingStatus: "CLOSED",
  currentSemester: 2,
  programDurationSemesters: 8,
  willGraduateIfPromoted: false,
  finalGrade: 4.1,
  normalizedGrade: 82,
  academicStatus: "PASSED",
  failedSubjects: 0,
  attendancePct: 92,
  englishPassed: true,
  selfReportSubmitted: true,
  computedClassification: "ELIGIBLE",
  effectiveClassification: "ELIGIBLE",
  evaluatedRules: [
    {
      ruleId: "r-1",
      indicator: "finalGrade",
      operator: ">=",
      expectedValue: 3,
      actualValue: 4.1,
      blocking: true,
      passed: true,
      source: "MODEL",
    },
  ],
  manualAdjustmentReason: null,
  adjustedById: null,
  adjustedByName: null,
  adjustedAt: null,
  evaluatedAt: "2027-07-01T10:00:00.000Z",
  updatedAt: "2027-07-01T10:00:00.000Z",
  exceptionRequest: null,
  promotion: null,
};

describe("promotionService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("evaluates a closed period and validates response schema", async () => {
    postMock.mockResolvedValueOnce({
      periodId: "per-1",
      iesId: "ies-1",
      evaluatedCount: 1,
      skippedExecutedCount: 0,
      eligibleCount: 1,
      notEligibleCount: 0,
      requiresDecisionCount: 0,
      evaluations: [sampleEvaluation],
    });

    const result = await promotionService.evaluate({ periodId: "per-1", iesId: "ies-1" });
    expect(postMock).toHaveBeenCalledWith("/promotion-evaluations", {
      periodId: "per-1",
      iesId: "ies-1",
    });
    expect(result.evaluatedCount).toBe(1);
    expect(result.evaluations[0]?.beneficiaryName).toBe("Ana Gomez");
  });

  it("lists evaluations with query parameters and parses pagination", async () => {
    getMock.mockResolvedValueOnce({
      data: [sampleEvaluation],
      meta: {
        page: 1,
        limit: 15,
        total: 1,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      },
    });

    const page = await promotionService.listEvaluations({
      page: 1,
      limit: 15,
      periodId: "per-1",
      classification: "ELIGIBLE",
    });
    expect(getMock).toHaveBeenCalledWith(
      "/promotion-evaluations?page=1&limit=15&periodId=per-1&classification=ELIGIBLE",
      { signal: undefined },
    );
    expect(page.data).toHaveLength(1);
    expect(page.meta.total).toBe(1);
  });

  it("adjusts manual classification with mandatory reason", async () => {
    patchMock.mockResolvedValueOnce({
      ...sampleEvaluation,
      effectiveClassification: "NOT_ELIGIBLE",
      manualAdjustmentReason: "Validacion de actas",
    });

    const updated = await promotionService.adjustEvaluation("eval-1", {
      classification: "NOT_ELIGIBLE",
      reason: "Validacion de actas",
    });
    expect(patchMock).toHaveBeenCalledWith("/promotion-evaluations/eval-1/adjustment", {
      classification: "NOT_ELIGIBLE",
      reason: "Validacion de actas",
    });
    expect(updated.effectiveClassification).toBe("NOT_ELIGIBLE");
  });

  it("submits and reviews exceptions, and executes promotions", async () => {
    postMock.mockResolvedValueOnce({
      id: "exc-1",
      iesId: "ies-1",
      iesName: "IES Atlantico",
      evaluationId: "eval-1",
      beneficiaryId: "ben-1",
      beneficiaryName: "Ana Gomez",
      documentNumber: "1001001",
      programId: "prog-1",
      programName: "Ingenieria",
      periodId: "per-1",
      periodCode: "2027-1",
      currentSemester: 2,
      programDurationSemesters: 8,
      computedClassification: "NOT_ELIGIBLE",
      effectiveClassification: "NOT_ELIGIBLE",
      reason: "Medical recovery",
      status: "REJECTED",
      requestedById: "u-op",
      requestedByName: "Operator",
      requestedAt: "2027-07-02T10:00:00.000Z",
      reviewedById: "u-admin",
      reviewedByName: "Admin",
      reviewedAt: "2027-07-03T10:00:00.000Z",
      reviewComment: "Insufficient evidence",
      createdAt: "2027-07-02T10:00:00.000Z",
      updatedAt: "2027-07-03T10:00:00.000Z",
    });

    const rejected = await promotionService.rejectException(
      "exc-1",
      "  Insufficient evidence  ",
    );
    expect(postMock).toHaveBeenCalledWith("/promotion-exceptions/exc-1/reject", {
      reason: "Insufficient evidence",
    });
    expect(rejected.status).toBe("REJECTED");

    postMock.mockResolvedValueOnce({
      periodId: "per-1",
      iesId: "ies-1",
      targetPeriodId: "per-2",
      executedCount: 1,
      promotedCount: 1,
      notPromotedCount: 0,
      exceptionApprovedCount: 0,
      graduatedCount: 0,
      nextTrackingRecordsCreatedCount: 1,
      skippedAlreadyPromotedCount: 0,
      skippedPendingTrackingCount: 0,
      promotions: [],
    });

    const exec = await promotionService.execute({
      periodId: "per-1",
      iesId: "ies-1",
      targetPeriodId: "per-2",
    });
    expect(exec.nextTrackingRecordsCreatedCount).toBe(1);
    expect(exec.skippedPendingTrackingCount).toBe(0);
  });

  it("reads an existing improvement plan and returns null on 404", async () => {
    getMock.mockResolvedValueOnce({
      id: "plan-1",
      beneficiaryId: "ben-1",
      periodId: "per-1",
      semester: 3,
      status: "OPEN",
      description: "Plan de acompañamiento académico por repitencia.",
      assigneeId: "u-op",
      alertId: "alert-1",
    });

    const plan = await promotionService.getImprovementPlan("promo-1");
    expect(getMock).toHaveBeenCalledWith("/promotions/promo-1/improvement-plan", {
      signal: undefined,
    });
    expect(plan).toEqual({
      id: "plan-1",
      beneficiaryId: "ben-1",
      periodId: "per-1",
      semester: 3,
      status: "OPEN",
      description: "Plan de acompañamiento académico por repitencia.",
      assigneeId: "u-op",
      alertId: "alert-1",
    });

    getMock.mockRejectedValueOnce(new MockApiError(404, "Improvement plan not found."));
    const missing = await promotionService.getImprovementPlan("promo-2");
    expect(missing).toBeNull();
  });
});
