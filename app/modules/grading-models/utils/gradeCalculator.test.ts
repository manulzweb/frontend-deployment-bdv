import { describe, expect, it } from "vitest";
import { roundToDecimals, simulateGrades, type GradeSimulationConfig } from "./gradeCalculator";
import { sanitizePositiveNumericText } from "./numericInput";

const config = (overrides: Partial<GradeSimulationConfig> = {}): GradeSimulationConfig => ({
  modelType: "CUTOFFS",
  gradeType: "WEIGHTED",
  missingCutoffPolicy: "EXCLUDE",
  scaleMin: 0,
  scaleMax: 5,
  decimals: 1,
  passingGrade: 3,
  riskThreshold: 3.2,
  components: [
    { position: 1, name: "Corte 1", weightPct: 30, required: true },
    { position: 2, name: "Corte 2", weightPct: 30, required: true },
    { position: 3, name: "Corte 3", weightPct: 40, required: true },
  ],
  ...overrides,
});

describe("simulateGrades (simulador de Leonardo, HU-03)", () => {
  it("pondera los cortes y aprueba con todas las notas", () => {
    const result = simulateGrades(config(), [
      { position: 1, value: 3 }, { position: 2, value: 4 }, { position: 3, value: 4.5 },
    ], null);
    expect(result).toMatchObject({ finalGrade: 3.9, outcome: "PASSED", reportedCount: 3, totalCount: 3 });
  });

  it("sin todos los cortes obligatorios solo estima y marca riesgo bajo el umbral", () => {
    const result = simulateGrades(config(), [{ position: 1, value: 2.5 }, { position: 2, value: null }], null);
    expect(result).toMatchObject({ estimatedGrade: 2.5, finalGrade: null, outcome: "AT_RISK" });
  });

  it("con PROGRESS convierte el porcentaje a la escala", () => {
    const result = simulateGrades(
      config({ gradeType: "PROGRESS", components: [{ position: 1, name: "Avance", weightPct: 100, required: true }] }),
      [{ position: 1, value: 80 }],
      null,
    );
    expect(result.finalGrade).toBe(4);
  });

  it("nota única: reprueba por debajo de la nota mínima", () => {
    expect(simulateGrades(config({ modelType: "SINGLE_GRADE" }), [], 2.94)).toMatchObject({ finalGrade: 2.9, outcome: "FAILED" });
  });

  it("M2 acumulado: la nota es la del último corte, no un promedio", () => {
    const result = simulateGrades(config({ gradeType: "CUMULATIVE" }), [
      { position: 1, value: 2 }, { position: 2, value: 3.5 }, { position: 3, value: 4 },
    ], null);
    expect(result).toMatchObject({ estimatedGrade: 4, finalGrade: 4, outcome: "PASSED" });
  });

  it("M2 acumulado incompleto: estima con el último corte reportado", () => {
    const result = simulateGrades(config({ gradeType: "CUMULATIVE" }), [{ position: 1, value: 2.8 }], null);
    expect(result).toMatchObject({ estimatedGrade: 2.8, finalGrade: null, outcome: "AT_RISK" });
  });

  it("M2 ignora los pesos que hayan quedado en el formulario", () => {
    const result = simulateGrades(config({ gradeType: "CUMULATIVE" }), [
      { position: 1, value: 5 }, { position: 2, value: 5 }, { position: 3, value: 3 },
    ], null);
    expect(result.finalGrade).toBe(3);
  });

  it("promedio simple de nota única: todas pesan igual", () => {
    const result = simulateGrades(
      config({ modelType: "SINGLE_GRADE", singleGradeMode: "AVERAGE", averageType: "SIMPLE" }),
      [{ position: 1, value: 3 }, { position: 2, value: 4 }, { position: 3, value: 5 }],
      null,
    );
    expect(result.finalGrade).toBe(4);
  });

  it("promedio ponderado de nota única usa los pesos", () => {
    const result = simulateGrades(
      config({ modelType: "SINGLE_GRADE", singleGradeMode: "AVERAGE", averageType: "WEIGHTED" }),
      [{ position: 1, value: 3 }, { position: 2, value: 4 }, { position: 3, value: 5 }],
      null,
    );
    expect(result.finalGrade).toBe(4.1);
  });

  it("redondea con los decimales del modelo", () => {
    expect(roundToDecimals(3.25, 1)).toBe(3.3);
    expect(roundToDecimals(3.245, 2)).toBe(3.25);
  });

  it("ignora notas negativas, NaN o fuera de la escala en el simulador", () => {
    expect(simulateGrades(config({ modelType: "SINGLE_GRADE" }), [], -2)).toMatchObject({
      estimatedGrade: null,
      finalGrade: null,
      outcome: null,
      reportedCount: 0,
    });
    expect(simulateGrades(config({ modelType: "SINGLE_GRADE" }), [], 6)).toMatchObject({
      estimatedGrade: null,
      finalGrade: null,
      outcome: null,
      reportedCount: 0,
    });
    expect(
      simulateGrades(config(), [
        { position: 1, value: -1 },
        { position: 2, value: 4 },
        { position: 3, value: 5.5 },
      ], null),
    ).toMatchObject({
      estimatedGrade: 4,
      finalGrade: null,
      reportedCount: 1,
    });
  });

  it("limpia letras y signos negativos en texto numérico", () => {
    expect(sanitizePositiveNumericText("-3.5abc")).toBe("3.5");
    expect(sanitizePositiveNumericText("1e2+4")).toBe("124");
    expect(sanitizePositiveNumericText("2.5", { allowDecimal: false })).toBe("25");
  });
});
