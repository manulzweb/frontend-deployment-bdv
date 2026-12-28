import { describe, expect, it } from "vitest";
import type { CondonationPlan } from "~/modules/condonation-plans/services/planService";
import type { AcademicPeriod, PeriodIesConfig } from "~/modules/periods/types/period.types";
import type { Report } from "~/modules/reports/reportService";
import {
  buildOperatorRiskSummary,
  formatPct,
  iesClosureStatusInfo,
  mergeSupervisorQueue,
  reportPeriodCode,
  summarizeOperatorPlans,
} from "./roleHomeHelpers";

function makePlan(id: string, status: CondonationPlan["status"], startDate = "2026-08-01"): CondonationPlan {
  return {
    id,
    iesId: "ies-1",
    beneficiaryId: `ben-${id}`,
    periodId: "p-2026-2",
    modality: "Servicio social comunitario",
    year: 2026,
    durationValue: 40,
    durationUnit: "HOURS",
    intensityHours: 40,
    startDate,
    endDate: "2026-11-30",
    status,
    version: 1,
  };
}

const samplePeriod: AcademicPeriod = {
  id: "p-2026-2",
  code: "2026-2",
  startDate: "2026-07-15T05:00:00.000Z",
  endDate: "2026-12-20T04:59:59.000Z",
  gradeDeadline: "2026-12-28T04:59:59.000Z",
  gradeCutoffWindows: [],
  selfReportWindows: [],
  status: "OPEN",
  createdAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-01T00:00:00.000Z",
};

const sampleConfig: PeriodIesConfig = {
  id: "cfg-1",
  periodId: "p-2026-2",
  iesId: "ies-1",
  extendedDeadline: null,
  extensionReason: null,
  closed: false,
  closedAt: null,
  closingReason: null,
  closureRequestedAt: null,
  closureRequestedById: null,
  closureRequestReason: null,
  createdAt: "2026-07-15T00:00:00.000Z",
  updatedAt: "2026-07-15T00:00:00.000Z",
};

describe("summarizeOperatorPlans", () => {
  it("cuenta estados y prioriza planes rechazados antes que borradores", () => {
    const plans: CondonationPlan[] = [
      makePlan("1", "DRAFT", "2026-08-01"),
      makePlan("2", "IN_PROGRESS"),
      makePlan("3", "REJECTED", "2026-07-20"),
      makePlan("4", "IN_REVIEW"),
      makePlan("5", "REPORT_SUBMITTED"),
      makePlan("6", "COMPLETED"),
      makePlan("7", "DRAFT", "2026-08-15"),
    ];

    const summary = summarizeOperatorPlans(plans, 5);
    expect(summary.total).toBe(7);
    expect(summary.draft).toBe(2);
    expect(summary.rejected).toBe(1);
    expect(summary.inReview).toBe(1);
    expect(summary.inProgress).toBe(1);
    expect(summary.reportSubmitted).toBe(1);
    expect(summary.completed).toBe(1);
    expect(summary.actionRequiredCount).toBe(3);
    expect(summary.actionablePlans.map((p) => p.id)).toEqual(["3", "7", "1"]);
  });
});

describe("iesClosureStatusInfo", () => {
  it("resuelve cierre solicitado, ampliación de plazo y periodo abierto", () => {
    expect(iesClosureStatusInfo(null, null)).toEqual({
      label: "Sin periodo activo",
      variant: "neutral",
      deadline: null,
    });

    expect(iesClosureStatusInfo(samplePeriod, sampleConfig)).toEqual({
      label: "Periodo abierto",
      variant: "success",
      deadline: "2026-12-28T04:59:59.000Z",
    });

    const requested: PeriodIesConfig = {
      ...sampleConfig,
      extendedDeadline: "2027-01-10T04:59:59.000Z",
      closureRequestedAt: "2026-12-18T12:00:00.000Z",
    };
    expect(iesClosureStatusInfo(samplePeriod, requested)).toEqual({
      label: "Cierre solicitado · en revisión",
      variant: "warning",
      deadline: "2027-01-10T04:59:59.000Z",
    });

    const closed: PeriodIesConfig = { ...requested, closed: true };
    expect(iesClosureStatusInfo(samplePeriod, closed).variant).toBe("neutral");
  });
});

describe("buildOperatorRiskSummary", () => {
  it("calcula niveles, sin información y porcentajes por dimensión excluyendo NO_DATA", () => {
    const result = buildOperatorRiskSummary(
      {
        high: 3,
        withoutData: 2,
        byLevel: { HIGH: 3, MODERATE: 2, LOW: 4, MINIMAL: 1 },
        byDimension: {
          ACADEMIC: { HIGH: 2, LOW: 2, NO_DATA: 6 },
          WELLBEING: {},
        },
      },
      12,
    );

    expect(result.levels.find((l) => l.key === "HIGH")?.count).toBe(3);
    expect(result.levels.find((l) => l.key === "NO_DATA")?.count).toBe(2);
    expect(result.dimensions[0]).toMatchObject({
      key: "ACADEMIC",
      highCount: 2,
      evaluatedCount: 4,
      highPct: 50,
    });
    expect(result.dimensions[1]).toMatchObject({
      key: "WELLBEING",
      evaluatedCount: 0,
      highPct: null,
    });
  });
});

describe("mergeSupervisorQueue", () => {
  it("intercala informes presentados y planes por aprobar sin duplicados hasta el límite", () => {
    const submitted = [makePlan("s1", "REPORT_SUBMITTED"), makePlan("s2", "REPORT_SUBMITTED")];
    const inReview = [makePlan("r1", "IN_REVIEW"), makePlan("r2", "IN_REVIEW"), makePlan("r3", "IN_REVIEW"), makePlan("r4", "IN_REVIEW")];

    const merged = mergeSupervisorQueue(submitted, inReview, 5);
    expect(merged.map((p) => p.id)).toEqual(["s1", "r1", "s2", "r2", "r3"]);
  });
});

describe("reportPeriodCode y formatPct", () => {
  it("resuelve código de periodo y porcentajes seguros", () => {
    const report: Report = {
      id: "rep-1",
      status: "READY",
      filters: { reportType: "COMPLIANCE", periodId: "p-2026-2" },
      rowCount: 10,
      createdAt: "2026-12-22T10:00:00Z",
      finishedAt: "2026-12-22T10:01:00Z",
    };
    const codes = new Map([["p-2026-2", "2026-2"]]);

    expect(reportPeriodCode(report, codes)).toBe("2026-2");
    expect(reportPeriodCode({ ...report, filters: { reportType: "RISK" } }, codes)).toBeNull();
    expect(formatPct(0, 0)).toBe("0 %");
    expect(formatPct(1, 4)).toBe("25 %");
  });
});
