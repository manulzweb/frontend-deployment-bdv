import { describe, expect, it } from "vitest";
import { gradingModelValidationSchema } from "./gradingModelSchema";
import { DEFAULT_FORM_VALUES } from "../utils/versionMapper";

const validValues = {
  ...DEFAULT_FORM_VALUES,
  code: "MOD-2027",
  name: "Modelo base 0 a 5",
};

describe("gradingModelValidationSchema", () => {
  it("acepta los valores válidos por defecto (escala 0 a 5)", async () => {
    await expect(gradingModelValidationSchema.validate(validValues)).resolves.toBeDefined();
  });

  it("rechaza valores negativos en escala, decimales, umbrales, pesos y reglas", async () => {
    const cases: Array<Record<string, unknown>> = [
      { scaleMin: -0.1 },
      { scaleMax: -5 },
      { decimals: -1 },
      { passingGrade: -3 },
      { riskThreshold: -1 },
      { tracksAttendance: true, minAttendancePct: -10 },
      { englishMode: "CURRICULAR", englishPassingGrade: -2 },
      { tracksFailedSubjects: true, maxFailedSubjects: -1 },
      {
        components: [
          { position: 1, name: "Corte 1", weightPct: -10, required: true },
          { position: 2, name: "Corte 2", weightPct: 110, required: true },
        ],
      },
    ];

    for (const override of cases) {
      await expect(
        gradingModelValidationSchema.validate({ ...validValues, ...override }),
      ).rejects.toThrow();
    }
  });

  it("exige escala mínima >= 0 y < 5, escala máxima > 0 y <= 5, y notas > 0 y <= 5", async () => {
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, scaleMin: 5 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, scaleMax: 0 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, scaleMax: 5.5 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, passingGrade: 0 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, passingGrade: 5.1 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, riskThreshold: 0 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, riskThreshold: 5.1 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({
        ...validValues,
        englishMode: "CURRICULAR",
        englishPassingGrade: 0,
      }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({
        ...validValues,
        englishMode: "CURRICULAR",
        englishPassingGrade: 5.1,
      }),
    ).rejects.toThrow();
  });

  it("rechaza letras, signos y notación científica en campos numéricos", async () => {
    const invalidStrings: Array<Record<string, unknown>> = [
      { scaleMin: "abc" },
      { scaleMax: "5e0" },
      { decimals: "1a" },
      { passingGrade: "3.5x" },
      { riskThreshold: "+3.2" },
      { tracksAttendance: true, minAttendancePct: "80%" },
      { englishMode: "CURRICULAR", englishPassingGrade: "tres" },
      { tracksFailedSubjects: true, maxFailedSubjects: "1.5" },
    ];

    for (const override of invalidStrings) {
      await expect(
        gradingModelValidationSchema.validate({ ...validValues, ...override }),
      ).rejects.toThrow();
    }
  });

  it("exige pesos > 0 cuando el modelo es ponderado y permite 0 en modelos sin pesos", async () => {
    await expect(
      gradingModelValidationSchema.validate({
        ...validValues,
        components: [
          { position: 1, name: "Corte 1", weightPct: 0, required: true },
          { position: 2, name: "Corte 2", weightPct: 100, required: true },
        ],
      }),
    ).rejects.toThrow(/mayor a 0/i);

    await expect(
      gradingModelValidationSchema.validate({
        ...validValues,
        gradeType: "CUMULATIVE",
        components: [
          { position: 1, name: "Corte 1", weightPct: 0, required: true },
          { position: 2, name: "Corte 2", weightPct: 0, required: true },
        ],
      }),
    ).resolves.toBeDefined();
  });

  it("limita decimales entre 0 y 2", async () => {
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, decimals: 3 }),
    ).rejects.toThrow();
    await expect(
      gradingModelValidationSchema.validate({ ...validValues, decimals: 2 }),
    ).resolves.toBeDefined();
  });
});
