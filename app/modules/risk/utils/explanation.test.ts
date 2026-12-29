import { describe, expect, it } from "vitest";
import { dimensionSummary, overallSummary, plainLabel, plainReason, plainValue, worstFirst, type ExplainedIndicator } from "./explanation";

const grade: ExplainedIndicator = { indicator: "normalized_grade", actual: 80.4, level: "LOW", rule: { operator: "<", value: 90, level: "LOW" } };
const attendance: ExplainedIndicator = { indicator: "attendance_pct", actual: 94, level: "MINIMAL", rule: null };
const english: ExplainedIndicator = { indicator: "english_passed", actual: 0, level: "MODERATE", rule: { operator: "=", value: 0, level: "MODERATE" } };

describe("plain reading of the risk explanation", () => {
  it("says the values in words", () => {
    expect(plainValue("normalized_grade", 80.4)).toBe("80,4 de 100");
    expect(plainValue("attendancePct", 94)).toBe("94 %");
    expect(plainValue("english_passed", 1)).toBe("Sí");
    expect(plainValue("self_report", 3)).toBe("En alerta");
    expect(plainValue("plan_status", 0)).toBe("Al día");
    expect(plainLabel("pass_rate")).toBe("Asignaturas aprobadas");
  });

  it("explains the level without operators or codes", () => {
    expect(plainReason(grade)).toBe("Por debajo de 90 de 100 se considera riesgo bajo.");
    expect(plainReason(attendance)).toBe("Dentro de lo esperado.");
    expect(plainReason(english)).toBe("");
    expect(plainReason({ indicator: "failed_subjects", actual: 2, level: "HIGH", rule: { operator: ">=", value: 2, level: "HIGH" } }))
      .toBe("Con 2 o más se considera riesgo alto.");
  });

  it("names what gives the level of a dimension", () => {
    expect(dimensionSummary({ level: "LOW", indicators: [grade, attendance] })).toBe("Tiene riesgo bajo por: Nota.");
    expect(dimensionSummary({ level: "MINIMAL", indicators: [attendance] })).toBe("Todo está dentro de lo esperado.");
    expect(worstFirst([attendance, grade, english]).map((item) => item.level)).toEqual(["MODERATE", "LOW", "MINIMAL"]);
  });

  it("says where the overall level comes from", () => {
    const contributions = [{ dimension: "ACADEMIC" as const, level: "LOW" as const, weight: 25 }, { dimension: "WELLBEING" as const, level: "MINIMAL" as const, weight: 25 }];
    expect(overallSummary({ level: "LOW", mode: "WORST", score: 33.33, contributions, criticalReasons: [] }))
      .toBe("Se toma el nivel del área con más riesgo: Académico.");
    expect(overallSummary({ level: "LOW", mode: "WEIGHTED", score: 16.67, contributions, criticalReasons: [] }))
      .toBe("Es el promedio de las áreas según su peso. Resultado: 16,7 de 100, donde 0 es sin riesgo y 100 es riesgo alto.");
  });
});
