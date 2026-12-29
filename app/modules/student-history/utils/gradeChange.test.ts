import { describe, expect, it } from "vitest";
import type { GradeEntry, GradeSnapshot } from "../services/historyService";
import { changeLabel, fieldChanges } from "./gradeChange";

const snapshot = (overrides: Partial<GradeSnapshot> = {}): GradeSnapshot => ({
  grade: 3, cumulativeGrade: null, progressPct: null, gradedOn: null, notGraded: false, notGradedReason: null, notes: null, status: "DRAFT", ...overrides,
});
const entry = (previousValue: GradeSnapshot | null, newValue: GradeSnapshot | null, reason: string | null = null): GradeEntry =>
  ({ id: "a", changedByName: "Ana", changedAt: "2026-08-01T10:00:00.000Z", reason, previousValue, newValue });

describe("grade changes", () => {
  it("names each kind of change", () => {
    const sent = snapshot({ status: "SUBMITTED" });
    expect(changeLabel(entry(null, snapshot()))).toBe("Registro");
    expect(changeLabel(entry(snapshot(), snapshot({ grade: 4 })))).toBe("Cambio del borrador");
    expect(changeLabel(entry(snapshot(), sent))).toBe("Envío");
    expect(changeLabel(entry(sent, snapshot({ status: "SUBMITTED", grade: 4 }), "Error de digitación"))).toBe("Corrección");
  });

  it("lists only what changed", () => {
    expect(fieldChanges(entry(snapshot(), snapshot({ grade: 3.55 })))).toEqual([{ label: "Nota", before: "3", after: "3,55" }]);
    expect(fieldChanges(entry(null, snapshot()))).toEqual([{ label: "Nota", before: null, after: "3" }]);
    expect(fieldChanges(entry(snapshot(), snapshot({ grade: null, notGraded: true, notGradedReason: "Incapacidad" })))).toEqual([
      { label: "Nota", before: "3", after: "Sin nota" },
      { label: "Motivo sin nota", before: "—", after: "Incapacidad" },
    ]);
  });
});
