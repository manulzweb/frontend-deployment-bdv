import { describe, expect, it } from "vitest";
import { EMPTY_FOLLOW_UP } from "../constants/followUp";
import { buildFollowUpSchema } from "../schemas/followUpSchema";
import type { GradingModelContext } from "../types/followUp.types";
import { academicRisk, componentLabel, dimensionLevel, momentLabel, parseDecimal, semesterProgress, todayInBogota } from "./followUpPreview";

const model: GradingModelContext = {
  versionId: "v1",
  modelName: "Modelo base",
  modelLabel: "Ponderado por corte",
  isCutoffModel: true,
  scaleMin: 0,
  scaleMax: 5,
  decimals: 2,
  passingGrade: 3,
  riskThreshold: 3.5,
  tracksAttendance: true,
  minAttendancePct: 80,
  tracksFailedSubjects: true,
  maxFailedSubjects: 1,
  components: [
    { name: "Corte 1", weightPct: 30, required: true, position: 1 },
    { name: "Corte 2", weightPct: 30, required: true, position: 2 },
    { name: "Corte 3", weightPct: 40, required: true, position: 3 },
  ],
};

describe("parseDecimal", () => {
  it("accepts a comma or a dot", () => {
    expect(parseDecimal("3,25")).toBe(3.25);
    expect(parseDecimal("4.1")).toBe(4.1);
  });
  it("rejects empty or invalid text", () => {
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("3,2,1")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
  });
});

describe("academicRisk", () => {
  const input = { attendance: 90, failedSubjects: 0 };
  it("uses the passing grade and the risk threshold of the model", () => {
    expect(academicRisk(model, { ...input, grade: 2.9 })).toBe("high");
    expect(academicRisk(model, { ...input, grade: 3.2 })).toBe("moderate");
    expect(academicRisk(model, { ...input, grade: 4 })).toBe("low");
    expect(academicRisk(model, { ...input, grade: null })).toBe("none");
  });
  it("raises it with low attendance or too many failed subjects", () => {
    expect(academicRisk(model, { grade: 4, attendance: 70, failedSubjects: 0 })).toBe("high");
    expect(academicRisk(model, { grade: 4, attendance: 90, failedSubjects: 2 })).toBe("high");
  });
});

describe("dimensionLevel", () => {
  it("takes the worst evaluated indicator and ignores «Sin información»", () => {
    expect(dimensionLevel([{ rating: "low", observation: "" }, { rating: "moderate", observation: "" }])).toBe("moderate");
    expect(dimensionLevel([{ rating: "none", observation: "" }, { rating: "minimal", observation: "" }])).toBe("minimal");
    expect(dimensionLevel([{ rating: "none", observation: "" }, { rating: "", observation: "" }])).toBe("none");
  });
});

describe("semesterProgress", () => {
  it("adds the weights up to the selected cutoff", () => {
    expect(semesterProgress(model, "2")).toBe(60);
  });
  it("is 100 % for the final grade", () => {
    expect(semesterProgress(model, "final")).toBe(100);
  });
  it("is null when the model has no weights", () => {
    const unweighted = { ...model, components: model.components.map((c) => ({ ...c, weightPct: null })) };
    expect(semesterProgress(unweighted, "2")).toBeNull();
  });
});

describe("componentLabel / momentLabel", () => {
  it("names cutoffs in Spanish by position, whatever the backend name", () => {
    const english = { ...model, components: [{ name: "First cutoff", weightPct: 100, required: true, position: 1 }] };
    expect(componentLabel(english, english.components[0])).toBe("Corte 1");
    expect(momentLabel(model, "3")).toBe("Corte 3");
    expect(momentLabel(model, "final")).toBe("Nota final");
  });
  it("uses «Nota» for single-grade models", () => {
    const single = { ...model, isCutoffModel: false, components: [model.components[0]] };
    expect(componentLabel(single, single.components[0])).toBe("Nota");
  });
});

describe("buildFollowUpSchema", () => {
  const filled = {
    ...EMPTY_FOLLOW_UP,
    periodId: "p1",
    cutoffPosition: "2",
    grade: "4,2",
    attendance: "95",
    cutoffDate: "2026-01-15",
    wellbeing: { physicalHealth: { rating: "low", observation: "" }, emotionalSocial: { rating: "none", observation: "" } },
    lifeProject: { goalsMotivation: { rating: "minimal", observation: "" }, futurePlan: { rating: "none", observation: "" } },
  };

  it("accepts a complete follow-up", async () => {
    await expect(buildFollowUpSchema(model).validate(filled)).resolves.toBeTruthy();
  });

  it("rejects a grade outside the scale", async () => {
    await expect(buildFollowUpSchema(model).validateAt("grade", { ...filled, grade: "5,5" })).rejects.toThrow(
      "La nota debe estar entre 0,00 y 5,00",
    );
  });

  it("requires the academic observation when the risk is high", async () => {
    const schema = buildFollowUpSchema(model);
    await expect(schema.validateAt("academicObservation", { ...filled, grade: "2,5" })).rejects.toThrow(
      "La observación es obligatoria",
    );
    await expect(
      schema.validateAt("academicObservation", { ...filled, grade: "2,5", academicObservation: "Bajo rendimiento" }),
    ).resolves.toBeTruthy();
  });

  it("rejects a cutoff date after today", async () => {
    const tomorrow = new Date(Date.now() + 2 * 86_400_000);
    await expect(
      buildFollowUpSchema(model).validateAt("cutoffDate", { ...filled, cutoffDate: todayInBogota(tomorrow) }),
    ).rejects.toThrow("posterior a hoy");
  });

  it("requires a rating on every indicator", async () => {
    const missing = { ...filled, wellbeing: { ...filled.wellbeing, physicalHealth: { rating: "", observation: "" } } };
    await expect(buildFollowUpSchema(model).validate(missing)).rejects.toThrow("Selecciona una valoración");
  });
});
