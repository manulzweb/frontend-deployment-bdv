import type { RiskLevel } from "~/modules/students/types/student.types";
import type {
  AggregationMode,
  ApiRiskLevel,
  RiskAssessment,
  RiskDimension,
  RiskTrend,
} from "../services/riskService";
import { RISK_DIMENSIONS } from "../services/riskService";

/** Backend level → the traffic light of the UI (`RISK_LABELS`, `risk-*` tokens). */
export function toRiskLevel(level: ApiRiskLevel | null | undefined): RiskLevel {
  switch (level) {
    case "MINIMAL": return "minimal";
    case "LOW": return "low";
    case "MODERATE": return "moderate";
    case "HIGH": return "high";
    default: return "none";
  }
}

export const DIMENSION_LABELS: Record<RiskDimension, string> = {
  ACADEMIC: "Académico",
  WELLBEING: "Bienestar",
  LIFE_PROJECT: "Proyecto de vida",
  CONDONATION: "Condonación",
  OVERALL: "General",
};

export const TREND_LABELS: Record<RiskTrend, string> = {
  IMPROVING: "Mejora",
  STABLE: "Estable",
  WORSENING: "Empeora",
};

export const MODE_LABELS: Record<AggregationMode, { label: string; hint: string }> = {
  WORST: { label: "Peor dimensión", hint: "El riesgo general es el de la dimensión más alta." },
  WEIGHTED: { label: "Ponderado", hint: "El riesgo general es el promedio de las dimensiones según su peso." },
};

/** The indicators the engine reads, per dimension (backend `indicators`), with their meaning. */
export const INDICATORS: Record<RiskDimension, ReadonlyArray<{ key: string; label: string; unit?: string }>> = {
  ACADEMIC: [
    { key: "normalized_grade", label: "Nota sobre 100", unit: "%" },
    { key: "grade", label: "Nota (final o estimada)" },
    { key: "estimated_grade", label: "Nota estimada" },
    { key: "final_grade", label: "Nota final" },
    { key: "attendance_pct", label: "Asistencia", unit: "%" },
    { key: "failed_subjects", label: "Asignaturas perdidas" },
    { key: "pass_rate", label: "Asignaturas aprobadas", unit: "%" },
    { key: "english_passed", label: "Inglés aprobado (1 sí, 0 no)" },
    { key: "failed", label: "Periodo reprobado (1 sí)" },
    { key: "at_risk", label: "Estado académico en riesgo (1 sí)" },
    { key: "not_promoted", label: "No promovido (1 sí)" },
  ],
  WELLBEING: [
    { key: "wellbeing", label: "Bienestar (1 a 5, el más bajo)" },
    { key: "physical_health", label: "Salud física y autocuidado (1 a 5)" },
    { key: "emotional_social", label: "Bienestar emocional y social (1 a 5)" },
    { key: "self_report", label: "Tendencia del autorreporte (0 muy positiva a 3 en alerta)" },
    { key: "interviews", label: "Entrevistas pendientes" },
  ],
  LIFE_PROJECT: [
    { key: "life_project", label: "Proyecto de vida (1 a 5, el más bajo)" },
    { key: "goals_motivation", label: "Metas y motivación (1 a 5)" },
    { key: "action_plan", label: "Plan de acción (1 a 5)" },
  ],
  CONDONATION: [
    { key: "plan_status", label: "Estado del plan (0 al día a 3 crítico)" },
    { key: "hours_pct", label: "Horas cumplidas", unit: "%" },
    { key: "approved_evidence", label: "Evidencias aprobadas" },
    { key: "rejections", label: "Rechazos del plan" },
  ],
  OVERALL: [{ key: "score", label: "Puntaje general" }],
};

const ALL_INDICATORS = new Map(Object.values(INDICATORS).flat().map((item) => [item.key, item]));

/** Rules may spell an indicator in camelCase ("estimatedGrade"); the engine reads snake_case. */
export const indicatorKey = (indicator: string) => indicator.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

export function indicatorLabel(indicator: string): string {
  return ALL_INDICATORS.get(indicatorKey(indicator))?.label ?? indicator;
}

const number = (value: number) => value.toLocaleString("es-CO", { maximumFractionDigits: 2 });

export function indicatorValue(indicator: string, value: number): string {
  return ALL_INDICATORS.get(indicatorKey(indicator))?.unit === "%" ? `${number(value)} %` : number(value);
}

/** Spanish text of the engine's critical reasons (it sends English). */
export function criticalReasonText(reason: string): string {
  if (/^Self-report is ON_ALERT/i.test(reason)) return "El autorreporte del estudiante está en alerta.";
  if (/^Beneficiary was not promoted/i.test(reason)) return "El estudiante no fue promovido.";
  return reason;
}

/** The overall assessment and one per dimension, in display order. */
export function splitAssessments(assessments: readonly RiskAssessment[]) {
  const byDimension = new Map(assessments.map((item) => [item.dimension, item]));
  return {
    overall: byDimension.get("OVERALL") ?? null,
    dimensions: RISK_DIMENSIONS.map((dimension) => ({ dimension, assessment: byDimension.get(dimension) ?? null })),
    calculatedAt: assessments.map((item) => item.calculatedAt).sort().at(-1) ?? null,
  };
}
