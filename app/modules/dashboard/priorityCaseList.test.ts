import { describe, expect, it } from "vitest";
import type { StudentRisk } from "~/modules/risk/services/riskService";
import { priorityCases } from "./priorityCaseList";

const student = (id: string, overrides: Partial<StudentRisk> = {}): StudentRisk => ({
  beneficiaryId: id, studentName: id, iesName: "IES", programId: "p", currentSemester: 1, level: "HIGH", trend: null,
  dimensions: { OVERALL: "HIGH" }, ...overrides,
});

describe("priorityCases", () => {
  it("puts the oldest open risk alert first and students without one last", () => {
    const cases = priorityCases(
      [student("none"), student("recent"), student("old"), student("low", { level: "LOW" })],
      [
        { beneficiaryId: "recent", alertType: "RISK_ESCALATION", createdAt: "2026-12-20T10:00:00.000Z" },
        { beneficiaryId: "old", alertType: "RISK_ESCALATION", createdAt: "2026-12-10T10:00:00.000Z" },
        { beneficiaryId: "old", alertType: "RISK_ESCALATION", createdAt: "2026-12-15T10:00:00.000Z" },
        { beneficiaryId: "none", alertType: "SELF_REPORT_MISSING", createdAt: "2026-12-01T10:00:00.000Z" },
      ],
    );
    expect(cases.map((item) => [item.student.beneficiaryId, item.since])).toEqual([
      ["old", "2026-12-10T10:00:00.000Z"], ["recent", "2026-12-20T10:00:00.000Z"], ["none", null],
    ]);
  });

  it("names the dimensions at high risk", () => {
    const [a, b] = priorityCases([
      student("a", { dimensions: { OVERALL: "HIGH", CONDONATION: "HIGH", ACADEMIC: "HIGH", WELLBEING: "LOW" } }), student("b"),
    ], []);
    expect(a.reason).toBe("Académico, Condonación");
    expect(b.reason).toBe("Riesgo general");
  });
});
