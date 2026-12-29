import type { ImprovementPlan, PromotionRule, StudentPromotion } from "./studentPromotionService";

const INDICATORS: Record<string, string> = {
  finalGrade: "Nota final",
  normalizedGrade: "Nota sobre 100",
  failedSubjects: "Materias perdidas",
  attendancePct: "Asistencia (%)",
  englishPassed: "Inglés aprobado",
  selfReportSubmitted: "Autorreporte enviado",
  academicStatus: "Estado académico",
  trackingStatus: "Ficha de seguimiento",
};
const OPERATORS: Record<string, string> = {
  ">=": "mínimo ", ">": "más de ", "<=": "máximo ", "<": "menos de ", "!=": "distinto de ", "=": "",
};
const VALUES: Record<string, string> = {
  CLOSED: "cerrada", OPEN: "abierta", CLOSURE_REQUESTED: "cierre solicitado", CORRECTION_PENDING: "por corregir",
  PASSED: "aprobado", AT_RISK: "en riesgo", FAILED: "reprobado", IN_PROGRESS: "en curso",
};

function valueText(value: PromotionRule["actualValue"]): string {
  if (value === null) return "sin registro";
  if (typeof value === "boolean") return value ? "sí" : "no";
  if (typeof value === "number") return value.toLocaleString("es-CO", { maximumFractionDigits: 2 });
  return VALUES[value] ?? value;
}

/** An unmet requirement: "Nota final: 2,8 (se pedía mínimo 3)". */
export function requirementText(rule: PromotionRule): string {
  const label = INDICATORS[rule.indicator] ?? "Otro requisito";
  return `${label}: ${valueText(rule.actualValue)} (se pedía ${OPERATORS[rule.operator] ?? ""}${valueText(rule.expectedValue)})`;
}

export function semesterChange({ graduated, result, previousSemester, newSemester }: StudentPromotion): string {
  if (graduated) return `Terminaste el semestre ${previousSemester} y te graduaste`;
  if (result === "NOT_PROMOTED") return `Continúas en el semestre ${newSemester}`;
  return `Pasaste del semestre ${previousSemester} al ${newSemester}`;
}

/** The backend writes the plan it opens by itself in English; any other text is shown as saved. */
export function improvementPlanText({ description, semester }: ImprovementPlan): string {
  if (!/^Review the unmet requirements for semester/i.test(description)) return description;
  return `Revisa con tu institución los requisitos que faltaron en el semestre ${semester}, acuerden acciones para mejorar y evalúen el avance antes de la próxima promoción.`;
}

export const planStatusText = (status: string) =>
  ({ OPEN: "En curso", CLOSED: "Completado" })[status] ?? "Sin información";
