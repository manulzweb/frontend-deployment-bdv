import { describe, expect, it } from "vitest";
import type { TrackingGradingModel, TrackingRecord } from "../services/trackingRecordService";
import { initialMetrics, metricsChanged, metricsPayload, validateMetrics } from "./metrics";
import {
  closureBlockers,
  cutoffChanged,
  cutoffFormValues,
  cutoffPayload,
  indicatorValueLabel,
  validateCutoff,
  warningText,
  withDecimalComma,
  type CutoffFormValues,
} from "./tracking";

const model = (overrides: Partial<TrackingGradingModel> = {}): TrackingGradingModel => ({
  name: "Ponderado", modelType: "CUTOFFS", version: 1, scaleMin: 0, scaleMax: 5, decimals: 1, passingGrade: 3, riskThreshold: 3.5,
  tracksAttendance: true, minAttendancePct: 80, englishMode: "NOT_APPLICABLE", englishPassingGrade: null,
  tracksMerits: false, tracksFailedSubjects: true, maxFailedSubjects: 1,
  cutoffConfig: { gradeType: "WEIGHTED", projectProgress: null },
  components: [
    { id: "c-1", position: 1, name: "First", weightPct: 30, required: true },
    { id: "c-2", position: 2, name: "Second", weightPct: 70, required: true },
  ],
  ...overrides,
});

const record = (overrides: Partial<TrackingRecord> = {}): TrackingRecord => ({
  id: "rec-1", iesId: "ies-1", beneficiaryId: "ben-1", periodId: "per-1", programId: "prog-1", semester: 3,
  estimatedGrade: null, finalGrade: null, normalizedGrade: null, academicStatus: "IN_PROGRESS",
  attendancePct: null, failedSubjects: null, merits: null, observations: null, recommendations: null, returnComment: null,
  status: "OPEN", closedAt: null, updatedAt: "2026-08-01T13:00:00.000Z", cutoffGrades: [], englishRecord: null,
  gradingModel: model(),
  ...overrides,
});

const submitted = (componentId: string, grade: number) => ({
  id: `g-${componentId}`, componentId, grade, cumulativeGrade: null, progressPct: null, gradedOn: null, notGraded: false,
  notGradedReason: null, notes: null, status: "SUBMITTED" as const, correctionReason: null, submittedAt: null, updatedAt: "x",
});

const values = (overrides: Partial<CutoffFormValues> = {}): CutoffFormValues => ({ ...cutoffFormValues(undefined), ...overrides });
const period = { start: "2026-02-01", end: "2026-06-30" };

describe("validateCutoff", () => {
  it("rejects a grade out of the model scale", () => {
    expect(validateCutoff(values({ value: "5,5" }), { model: model(), period, mode: "draft" }).value).toBe("La nota debe estar entre 0,0 y 5,0.");
    expect(validateCutoff(values({ value: "-1" }), { model: model(), period, mode: "draft" }).value).toBeDefined();
  });

  it("rejects more decimals than the model allows", () => {
    expect(validateCutoff(values({ value: "3,85" }), { model: model(), period, mode: "draft" }).value).toBe("Usa máximo 1 decimal.");
    expect(validateCutoff(values({ value: "3,8" }), { model: model(), period, mode: "draft" }).value).toBeUndefined();
  });

  it("allows an empty draft but requires the grade to submit", () => {
    expect(validateCutoff(values(), { model: model(), period, mode: "draft" })).toEqual({});
    expect(validateCutoff(values(), { model: model(), period, mode: "submit" }).value).toBe("Escribe la nota.");
  });

  it("requires a reason when the cutoff has no grade", () => {
    expect(validateCutoff(values({ notGraded: true }), { model: model(), period, mode: "submit" }).notGradedReason).toBeDefined();
    expect(validateCutoff(values({ notGraded: true, notGradedReason: "Retiro" }), { model: model(), period, mode: "submit" })).toEqual({});
  });

  it("requires the date inside the period", () => {
    expect(validateCutoff(values({ value: "4", gradedOn: "2026-07-15" }), { model: model(), period, mode: "draft" }).gradedOn)
      .toBe("La fecha debe estar dentro del periodo académico.");
  });

  it("requires the progress on progress models and checks the projected grade", () => {
    const progress = model({ cutoffConfig: { gradeType: "PROGRESS", projectProgress: true } });
    expect(validateCutoff(values({ value: "2" }), { model: progress, period, mode: "submit" }).progressPct).toBe("Escribe el porcentaje de avance.");
    expect(validateCutoff(values({ value: "3", progressPct: "50" }), { model: progress, period, mode: "submit" }).progressPct)
      .toBe("Con ese avance, la nota proyectada supera la escala del modelo.");
    expect(validateCutoff(values({ value: "2", progressPct: "50" }), { model: progress, period, mode: "submit" })).toEqual({});
  });

  it("requires the correction reason", () => {
    expect(validateCutoff(values({ value: "4" }), { model: model(), period, mode: "correct" }).correctionReason).toBeDefined();
  });
});

describe("cutoffPayload", () => {
  it("sends grade on weighted models and cumulativeGrade with progress on cumulative ones", () => {
    expect(cutoffPayload(values({ value: "3,8" }), model())).toEqual({ grade: 3.8, gradedOn: null, notGraded: false, notGradedReason: null, notes: null });
    const cumulative = model({ cutoffConfig: { gradeType: "CUMULATIVE", projectProgress: null } });
    expect(cutoffPayload(values({ value: "3,8", progressPct: "40" }), cumulative)).toMatchObject({ cumulativeGrade: 3.8, progressPct: 40 });
  });

  it("sends no grade when the cutoff has none", () => {
    expect(cutoffPayload(values({ value: "4", notGraded: true, notGradedReason: " Retiro " }), model()))
      .toMatchObject({ grade: null, notGraded: true, notGradedReason: "Retiro" });
  });
});

describe("closureBlockers", () => {
  it("lists the cutoffs not submitted yet", () => {
    expect(closureBlockers(record({ cutoffGrades: [submitted("c-1", 4)] }))).toEqual(["Falta enviar: Corte 2."]);
  });

  it("asks for observations when the student is at risk", () => {
    const blockers = closureBlockers(record({
      cutoffGrades: [submitted("c-1", 3), submitted("c-2", 3.2)], finalGrade: 3.1, academicStatus: "AT_RISK",
    }));
    expect(blockers).toEqual(["Escribe las observaciones del periodo: el estado académico es en riesgo o reprobado."]);
  });

  it("asks for extracurricular English", () => {
    const blockers = closureBlockers(record({
      cutoffGrades: [submitted("c-1", 4), submitted("c-2", 4)], finalGrade: 4,
      gradingModel: model({ englishMode: "EXTRACURRICULAR" }),
    }));
    expect(blockers).toEqual(["Registra el inglés extracurricular en «Datos del periodo»."]);
  });

  it("is empty when the record is ready", () => {
    expect(closureBlockers(record({ cutoffGrades: [submitted("c-1", 4), submitted("c-2", 4)], finalGrade: 4, academicStatus: "PASSED" }))).toEqual([]);
  });
});

describe("display helpers", () => {
  it("translates the backend warnings", () => {
    expect(warningText({ code: "SHARP_GRADE_DROP", message: "x", previousGrade: 4.5, currentGrade: 3.2 }, 1))
      .toBe("La nota bajó de 4,5 a 3,2 frente al corte anterior.");
    expect(warningText({ code: "LOW_ATTENDANCE", message: "x" }, 1)).toBe("La asistencia está por debajo del mínimo del modelo.");
  });

  it("labels indicator values", () => {
    expect(indicatorValueLabel({ scale: "LEVEL", value: "MEDIUM" })).toBe("Medio");
    expect(indicatorValueLabel({ scale: "NUMERIC", value: 4 })).toBe("4 de 5");
    expect(indicatorValueLabel({ scale: null, value: "Bueno" })).toBe("Bueno");
  });
});

describe("metrics", () => {
  it("only sends the fields the model tracks", () => {
    const current = record({ gradingModel: model({ tracksAttendance: false, tracksFailedSubjects: false }) });
    const payload = metricsPayload({ ...initialMetrics(current), attendancePct: "90", observations: " Bien " }, current);
    expect(payload).toEqual({ observations: "Bien", recommendations: null });
  });

  it("checks the attendance range and the failed subjects", () => {
    const errors = validateMetrics({ ...initialMetrics(record()), attendancePct: "120", failedSubjects: "1,5" }, record());
    expect(errors.attendancePct).toBe("La asistencia debe estar entre 0 y 100.");
    expect(errors.failedSubjects).toBeDefined();
  });

  it("sends extracurricular English when the model asks for it", () => {
    const current = record({ gradingModel: model({ englishMode: "EXTRACURRICULAR" }) });
    expect(metricsPayload({ ...initialMetrics(current), englishGrade: "4,2", languageLevel: "B1" }, current).englishRecord)
      .toEqual({ applies: true, grade: 4.2, languageLevel: "B1" });
    expect(metricsPayload({ ...initialMetrics(current), englishApplies: false }, current).englishRecord).toEqual({ applies: false });
  });
});

describe("unsaved changes", () => {
  it("turns dots into commas", () => {
    expect(withDecimalComma("3.8")).toBe("3,8");
    expect(withDecimalComma("3,8")).toBe("3,8");
  });

  it("detects a changed cutoff but not a lone correction reason", () => {
    const saved = cutoffFormValues(undefined);
    expect(cutoffChanged(saved, undefined)).toBe(false);
    expect(cutoffChanged({ ...saved, correctionReason: "x" }, undefined)).toBe(false);
    expect(cutoffChanged({ ...saved, value: "3,8" }, undefined)).toBe(true);
  });

  it("detects changed period data", () => {
    const current = record();
    const saved = initialMetrics(current);
    expect(metricsChanged(saved, current)).toBe(false);
    expect(metricsChanged({ ...saved, observations: "Nueva observación" }, current)).toBe(true);
  });
});
