import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AcademicResult } from "../services/academicResultsService";
import { AcademicResultCard } from "./AcademicResultCard";

const components = [1, 2, 3].map((position) => ({ id: `c-${position}`, position, name: `Corte ${position}` }));
const submitted = (...ids: string[]) => ids.map((componentId) => ({ componentId, status: "SUBMITTED" as const }));
const base: AcademicResult = {
  id: "t-1", periodId: "p-1", periodCode: "2026-1", semester: 3, estimatedGrade: 3.75, finalGrade: null,
  normalizedGrade: null, academicStatus: "IN_PROGRESS", components, cutoffGrades: submitted("c-1", "c-2"),
};
const html = (changes: Partial<AcademicResult> = {}) =>
  renderToStaticMarkup(createElement(AcademicResultCard, { result: { ...base, ...changes } }));

describe("AcademicResultCard", () => {
  it("marks the grade as estimated while a cutoff is missing", () => {
    const card = html();
    expect(card).toContain("Nota estimada");
    expect(card).toContain("3,75");
    expect(card).toContain(">Estimada<");
    expect(card).toContain("Pendiente por enviar: Corte 3.");
    expect(card).not.toContain("Nota final<");
  });

  it("shows the final and normalized grades once every cutoff is submitted", () => {
    const card = html({
      finalGrade: 4.18, estimatedGrade: 4.18, normalizedGrade: 83.6, academicStatus: "PASSED",
      cutoffGrades: submitted("c-1", "c-2", "c-3"),
    });
    expect(card).toContain("Nota final");
    expect(card).toContain("4,18");
    expect(card).toContain("83,6");
    expect(card).toContain("de 100");
    expect(card).not.toContain("Estimada");
  });

  // 3.99 fails a 4.0 minimum: rounding it to 4 would contradict the status.
  it("never rounds a grade up", () => {
    expect(html({ finalGrade: 3.99, academicStatus: "FAILED" })).toContain("3,99");
  });

  it.each([
    ["PASSED", "Aprobado"], ["FAILED", "Reprobado"], ["AT_RISK", "En riesgo"], ["IN_PROGRESS", "En curso"],
  ] as const)("labels %s as %s", (academicStatus, label) => {
    expect(html({ academicStatus })).toContain(label);
  });

  it("handles a record without grades and does not count a draft as submitted", () => {
    const card = html({ estimatedGrade: null, cutoffGrades: [{ componentId: "c-1", status: "DRAFT" }] });
    expect(card).toContain("—");
    expect(card).not.toContain(">Estimada<");
    expect(card).toContain("Pendiente por enviar: Corte 1, Corte 2, Corte 3.");
  });

  it("offers no way to edit a result", () => {
    expect(html()).not.toMatch(/<(input|select|textarea|button)|contenteditable/i);
  });
});
