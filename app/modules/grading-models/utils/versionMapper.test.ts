import { describe, expect, it } from "vitest";
import { ApiError } from "~/shared/api/httpClient";
import type { GradingModelVersion } from "../types/gradingModel.types";
import { gradingErrorMessages } from "./apiMessages";
import { DEFAULT_FORM_VALUES, toCreatePayload, toFormValues, toVersionContent } from "./versionMapper";

describe("toVersionContent (reglas de rules/version-content.rules.ts)", () => {
  it("M1 ponderado: cutoffConfig con pesos y sin singleGradeConfig", () => {
    const content = toVersionContent(DEFAULT_FORM_VALUES);
    expect(content.cutoffConfig).toEqual({ gradeType: "WEIGHTED", projectProgress: null, missingCutoffPolicy: "EXCLUDE" });
    expect(content.singleGradeConfig).toBeNull();
    expect(content.components.map((c) => c.weightPct)).toEqual([30, 30, 40]);
  });

  it("M2 acumulado: los cortes van sin peso", () => {
    const content = toVersionContent({ ...DEFAULT_FORM_VALUES, gradeType: "CUMULATIVE" });
    expect(content.components.every((c) => c.weightPct === null)).toBe(true);
  });

  it("M3 avance: projectProgress siempre booleano", () => {
    const content = toVersionContent({ ...DEFAULT_FORM_VALUES, gradeType: "PROGRESS", projectProgress: null });
    expect(content.cutoffConfig?.projectProgress).toBe(false);
  });

  it("nota directa: una sola nota y averageType null", () => {
    const content = toVersionContent({ ...DEFAULT_FORM_VALUES, modelType: "SINGLE_GRADE", singleGradeMode: "DIRECT" });
    expect(content.cutoffConfig).toBeNull();
    expect(content.singleGradeConfig).toEqual({ mode: "DIRECT", averageType: null });
    expect(content.components).toHaveLength(1);
  });

  it("valores opcionales en null cuando no se controlan", () => {
    const content = toVersionContent({ ...DEFAULT_FORM_VALUES, minAttendancePct: 80, maxFailedSubjects: 2, englishPassingGrade: 3 });
    expect([content.minAttendancePct, content.maxFailedSubjects, content.englishPassingGrade]).toEqual([null, null, null]);
  });

  it("el código va en mayúsculas al crear", () => {
    expect(toCreatePayload({ ...DEFAULT_FORM_VALUES, code: " m1-ies ", name: "Modelo" }).code).toBe("M1-IES");
  });
});

describe("toFormValues", () => {
  it("lee una versión del backend en el orden de sus cortes", () => {
    const version = {
      ...toVersionContent(DEFAULT_FORM_VALUES),
      id: "v1", version: 1, status: "PUBLISHED", publishedAt: null,
      model: { id: "m1", code: "M1", name: "Ponderado", modelType: "CUTOFFS", active: true },
      components: [
        { id: "c2", position: 2, name: "B", weightPct: 60, required: true },
        { id: "c1", position: 1, name: "A", weightPct: 40, required: false },
      ],
    } as GradingModelVersion;
    const values = toFormValues(version);
    expect(values.code).toBe("M1");
    expect(values.components.map((c) => c.name)).toEqual(["A", "B"]);
  });
});

describe("gradingErrorMessages", () => {
  it("traduce cada problema de un 400", () => {
    const error = new ApiError(400, "x", { message: ["scaleMin must be lower than scaleMax.", "The weights must add up to 100 (they add up to 90)."] });
    expect(gradingErrorMessages(error, "")).toEqual([
      "La escala mínima debe ser menor que la máxima.",
      "Los pesos deben sumar 100 % (suman 90 %).",
    ]);
  });

  it("explica el 403 y quita ids de los mensajes desconocidos", () => {
    expect(gradingErrorMessages(new ApiError(403, "Forbidden"), "")[0]).toMatch(/permiso/);
    const unknown = new ApiError(404, "x", { message: 'Grading model version "3f2b1c9e-1234-4abc-9def-0123456789ab" does not exist.' });
    expect(gradingErrorMessages(unknown, "")[0]).not.toMatch(/3f2b1c9e/);
  });
});
