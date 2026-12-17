import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type {
  AverageType, EnglishMode, GradeType, MissingCutoffPolicy, ModelType, Periodicity, RiskDimension,
  RiskLevel, RuleOperator, SingleMode, VersionStatus,
} from "../types/grading.types";

export const MODEL_TYPE_LABEL: Record<ModelType, string> = {
  CUTOFFS: "Por cortes",
  SINGLE_GRADE: "Nota única",
};

export const VERSION_STATUS_BADGE: StatusBadgeMap<VersionStatus> = {
  DRAFT: { label: "Borrador", variant: "warning" },
  PUBLISHED: { label: "Publicada", variant: "success" },
  ARCHIVED: { label: "Archivada", variant: "neutral" },
};

export const PERIODICITY_LABEL: Record<Periodicity, string> = {
  SEMIANNUAL: "Semestral",
  QUARTERLY: "Trimestral",
  FOUR_MONTH: "Cuatrimestral",
  ANNUAL: "Anual",
};

export const ENGLISH_MODE_LABEL: Record<EnglishMode, string> = {
  NOT_APPLICABLE: "No aplica",
  CURRICULAR: "Dentro del currículo",
  EXTRACURRICULAR: "Extracurricular obligatorio",
};

export const GRADE_TYPE_LABEL: Record<GradeType, string> = {
  WEIGHTED: "Ponderada",
  CUMULATIVE: "Acumulada",
  PROGRESS: "Porcentaje de avance",
};

export const GRADE_TYPE_HINT: Record<GradeType, string> = {
  WEIGHTED: "Cada corte tiene un peso; la nota final suma nota × peso.",
  CUMULATIVE: "Cada corte entrega la nota acumulada; la final es la última.",
  PROGRESS: "Cada corte informa qué porcentaje del periodo se evaluó y la nota acumulada.",
};

export const MISSING_POLICY_LABEL: Record<MissingCutoffPolicy, string> = {
  EXCLUDE: "Excluir del cálculo",
  ZERO: "Contar como cero",
};

export const SINGLE_MODE_LABEL: Record<SingleMode, string> = {
  DIRECT: "Nota directa",
  AVERAGE: "Promedio de notas",
};

export const AVERAGE_TYPE_LABEL: Record<AverageType, string> = {
  SIMPLE: "Promedio simple",
  WEIGHTED: "Promedio ponderado",
};

export const OPERATOR_LABEL: Record<RuleOperator, string> = {
  "<": "menor que",
  "<=": "menor o igual a",
  ">": "mayor que",
  ">=": "mayor o igual a",
  "=": "igual a",
  "!=": "distinto de",
};

export const DIMENSION_LABEL: Record<RiskDimension, string> = {
  ACADEMIC: "Académica",
  WELLBEING: "Bienestar",
  LIFE_PROJECT: "Proyecto de vida",
  CONDONATION: "Condonación",
  OVERALL: "General",
};

export const RISK_LEVEL_LABEL: Record<RiskLevel, string> = {
  NO_DATA: "Sin información",
  MINIMAL: "Mínimo",
  LOW: "Bajo",
  MODERATE: "Moderado",
  HIGH: "Alto",
};

export const RISK_LEVEL_TONE: Record<RiskLevel, "success" | "neutral" | "warning" | "danger" | "info"> = {
  NO_DATA: "neutral",
  MINIMAL: "success",
  LOW: "info",
  MODERATE: "warning",
  HIGH: "danger",
};

/**
 * Indicators the simulator knows how to evaluate. The backend accepts any key, so the form
 * also allows a custom indicator; these are suggestions with a readable name.
 */
export const INDICATORS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "finalGrade", label: "Nota final del periodo" },
  { key: "estimatedGrade", label: "Nota estimada" },
  { key: "normalizedGrade", label: "Nota normalizada (0–100)" },
  { key: "failedSubjects", label: "Asignaturas perdidas" },
  { key: "attendancePct", label: "Asistencia (%)" },
  { key: "englishGrade", label: "Nota de inglés" },
];

export function indicatorLabel(key: string) {
  return INDICATORS.find((item) => item.key === key)?.label ?? "Indicador personalizado";
}

const numberFormats = new Map<number, Intl.NumberFormat>();
/** Number in Colombian Spanish format with up to `decimals` digits. */
export function formatNumber(value: number | null | undefined, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  let format = numberFormats.get(decimals);
  if (!format) {
    format = new Intl.NumberFormat("es-CO", { maximumFractionDigits: decimals });
    numberFormats.set(decimals, format);
  }
  return format.format(value);
}

/** Fixed decimals, e.g. a grade on a 0–5 scale with 1 decimal → "3,5". */
export function formatGrade(value: number | null | undefined, decimals: number) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("es-CO", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

export function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
}

export function describeRule(indicator: string, operator: RuleOperator, value: number) {
  return `${indicatorLabel(indicator)} ${OPERATOR_LABEL[operator]} ${formatNumber(value)}`;
}
