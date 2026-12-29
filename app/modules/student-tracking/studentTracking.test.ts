import { afterEach, expect, it, vi } from "vitest";
import { answeredQuestions, type SelfReportQuestion } from "~/modules/self-reports/selfReportService";
import type { CutoffGrade } from "~/modules/follow-ups/services/trackingRecordService";
import { ApiError, httpClient } from "~/shared/api/httpClient";
import { cutoffDetail, snapshotText } from "./GradesView";
import { improvementPlanText, requirementText, semesterChange } from "./promotionText";
import { studentPromotionService, type StudentPromotion } from "./studentPromotionService";
import { trackingPath, trackingView } from "./views";

afterEach(() => { vi.restoreAllMocks(); });

const promotion: StudentPromotion = {
  id: "p1", periodCode: "2026-1", previousSemester: 3, newSemester: 4, result: "PROMOTED", graduated: false, evaluatedRules: [], createdAt: "2026-07-01T00:00:00Z",
};

it("abre la pestaña y el semestre pedidos, y Notas si la vista no existe", () => {
  expect(trackingPath("promocion", "a b")).toBe("/mi-seguimiento?vista=promocion&periodo=a+b");
  expect(trackingPath("notas", null)).toBe("/mi-seguimiento?vista=notas");
  expect(trackingView("promocion")).toBe("promocion");
  expect(trackingView("semaforo")).toBe("notas");
});

it("explica el resultado de la promoción", () => {
  expect(semesterChange(promotion)).toBe("Pasaste del semestre 3 al 4");
  expect(semesterChange({ ...promotion, result: "NOT_PROMOTED", newSemester: 3 })).toBe("Continúas en el semestre 3");
  expect(semesterChange({ ...promotion, graduated: true, previousSemester: 10 })).toBe("Terminaste el semestre 10 y te graduaste");
});

it("escribe los requisitos en español", () => {
  expect(requirementText({ indicator: "finalGrade", operator: ">=", expectedValue: 3, actualValue: 2.8, passed: false })).toBe("Nota final: 2,8 (se pedía mínimo 3)");
  expect(requirementText({ indicator: "trackingStatus", operator: "=", expectedValue: "CLOSED", actualValue: null, passed: false })).toBe("Ficha de seguimiento: sin registro (se pedía cerrada)");
  expect(requirementText({ indicator: "englishPassed", operator: "=", expectedValue: true, actualValue: false, passed: false })).toBe("Inglés aprobado: no (se pedía sí)");
});

it("traduce el plan que crea el sistema y respeta el escrito a mano", () => {
  const plan = { semester: 3, status: "OPEN" };
  expect(improvementPlanText({ ...plan, description: "Review the unmet requirements for semester 3, agree on corrective actions." })).toContain("semestre 3");
  expect(improvementPlanText({ ...plan, description: "Asistir a tutorías" })).toBe("Asistir a tutorías");
});

it("una promoción sin plan devuelve null y otros errores se informan", async () => {
  const get = vi.spyOn(httpClient, "get").mockRejectedValueOnce(new ApiError(404, "x")).mockRejectedValueOnce(new ApiError(500, "x"));
  await expect(studentPromotionService.improvementPlan("p/1")).resolves.toBeNull();
  expect(get.mock.calls[0][0]).toBe("/promotions/p%2F1/improvement-plan");
  await expect(studentPromotionService.improvementPlan("p1")).rejects.toBeInstanceOf(ApiError);
});

it("distingue notas confirmadas, provisionales y ausentes", () => {
  const cutoff = { notGraded: false, status: "SUBMITTED", gradedOn: null } as CutoffGrade;
  expect(cutoffDetail(undefined)).toBe("Aún sin nota");
  expect(cutoffDetail(cutoff)).toBe("Confirmada");
  expect(cutoffDetail({ ...cutoff, status: "DRAFT" })).toContain("Provisional");
  expect(cutoffDetail({ ...cutoff, notGraded: true, notGradedReason: "Incapacidad" })).toBe("Sin nota: Incapacidad");
  expect(snapshotText({ grade: null, cumulativeGrade: 3.5, notGraded: false }, 1)).toBe("3,5");
  expect(snapshotText({ grade: 3, cumulativeGrade: null, notGraded: true }, 1)).toBe("Sin nota");
});

it("muestra las respuestas y omite las preguntas condicionales que no aparecieron", () => {
  const question = (id: string, extra: Partial<SelfReportQuestion> = {}): SelfReportQuestion => ({
    id, code: id, text: `Pregunta ${id}`, responseType: "BINARY", required: false, conditionOptionId: null,
    options: [{ id: `${id}-si`, label: "Sí", value: "YES" }, { id: `${id}-no`, label: "No", value: "NO" }], ...extra,
  });
  const form = { id: "f", version: 1, questions: [
    question("1"), question("2", { conditionOptionId: "1-si" }), question("3", { conditionOptionId: "1-no" }), question("4", { responseType: "OPEN_TEXT", options: [] }),
  ] };
  const answers = [{ questionId: "1", optionId: "1-si", answerText: null }, { questionId: "4", optionId: null, answerText: "Bien" }];
  expect(answeredQuestions({ form, answers }).map(({ id, answer }) => [id, answer])).toEqual([["1", "Sí"], ["2", "Sin respuesta"], ["4", "Bien"]]);
});
