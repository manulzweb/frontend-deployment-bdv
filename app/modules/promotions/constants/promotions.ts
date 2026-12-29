import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type {
  PromotionClassification,
  PromotionExceptionStatus,
  PromotionResult,
  PromotionRuleSource,
} from "../types/promotion.types";

export const PROMOTION_CLASSIFICATION_BADGES: StatusBadgeMap<PromotionClassification> = {
  ELIGIBLE: { label: "Apto", variant: "success" },
  REQUIRES_DECISION: { label: "Requiere decisión", variant: "warning" },
  NOT_ELIGIBLE: { label: "No apto", variant: "danger" },
};

export const EXCEPTION_STATUS_BADGES: StatusBadgeMap<PromotionExceptionStatus> = {
  PENDING: { label: "Pendiente", variant: "warning" },
  APPROVED: { label: "Aprobada", variant: "success" },
  REJECTED: { label: "Rechazada", variant: "danger" },
};

export const PROMOTION_RESULT_BADGES: StatusBadgeMap<PromotionResult> = {
  PROMOTED: { label: "Promovido", variant: "success" },
  EXCEPTION_APPROVED: { label: "Promovido (excepción)", variant: "success" },
  NOT_PROMOTED: { label: "No promovido", variant: "neutral" },
};

export const IMPROVEMENT_PLAN_STATUS_BADGES: StatusBadgeMap<"OPEN" | "CLOSED"> = {
  OPEN: { label: "En seguimiento", variant: "warning" },
  CLOSED: { label: "Cerrado", variant: "success" },
};

export const PROMOTION_INDICATOR_LABELS: Record<string, string> = {
  finalGrade: "Nota final",
  normalizedGrade: "Nota normalizada",
  failedSubjects: "Materias perdidas",
  attendancePct: "Asistencia (%)",
  englishPassed: "Inglés extracurricular",
  selfReportSubmitted: "Autorreporte diligenciado",
  academicStatus: "Estado académico",
  trackingStatus: "Estado de la ficha",
};

export const RULE_SOURCE_LABELS: Record<PromotionRuleSource, string> = {
  MODEL: "Regla del modelo",
  GLOBAL: "Regla global",
  FALLBACK: "Respaldo académico",
  TRACKING_CLOSURE: "Cierre de ficha",
};

export const CLASSIFICATION_OPTIONS: ReadonlyArray<{
  value: PromotionClassification;
  label: string;
}> = [
  { value: "ELIGIBLE", label: "Apto" },
  { value: "REQUIRES_DECISION", label: "Requiere decisión" },
  { value: "NOT_ELIGIBLE", label: "No apto" },
];

export const EXCEPTION_STATUS_OPTIONS: ReadonlyArray<{
  value: PromotionExceptionStatus;
  label: string;
}> = [
  { value: "PENDING", label: "Pendiente" },
  { value: "APPROVED", label: "Aprobada" },
  { value: "REJECTED", label: "Rechazada" },
];

export const PROMOTION_RESULT_OPTIONS: ReadonlyArray<{
  value: PromotionResult;
  label: string;
}> = [
  { value: "PROMOTED", label: "Promovido" },
  { value: "EXCEPTION_APPROVED", label: "Promovido por excepción" },
  { value: "NOT_PROMOTED", label: "No promovido" },
];

export function formatRuleValue(value: number | string | boolean | null): string {
  if (value === null) return "Sin registro";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (value === "CLOSED") return "Cerrada";
  if (value === "OPEN") return "Abierta";
  if (value === "CLOSURE_REQUESTED") return "Cierre solicitado";
  if (value === "CORRECTION_PENDING") return "Por corregir";
  if (value === "PASSED") return "Aprobado";
  if (value === "AT_RISK") return "En riesgo";
  if (value === "FAILED") return "Reprobado";
  return String(value);
}
