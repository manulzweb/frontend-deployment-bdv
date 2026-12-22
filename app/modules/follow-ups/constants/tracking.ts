import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type {
  AcademicStatus,
  TrackingStatus,
  WellbeingCorrectionReason,
  WellbeingDimension,
  WellbeingIndicatorKey,
  WellbeingLevel,
} from "../services/trackingRecordService";

/** Statuses of the tracking record (F5). */
export const TRACKING_STATUS_BADGES: StatusBadgeMap<TrackingStatus> = {
  OPEN: { label: "Abierta", variant: "neutral" },
  CLOSURE_REQUESTED: { label: "Cierre solicitado", variant: "warning" },
  CORRECTION_PENDING: { label: "Pendiente de corrección", variant: "danger" },
  CLOSED: { label: "Cerrada", variant: "success" },
};

/** Academic status the backend computes from the grades and metrics. */
export const ACADEMIC_STATUS_BADGES: StatusBadgeMap<AcademicStatus> = {
  IN_PROGRESS: { label: "En curso", variant: "neutral" },
  PASSED: { label: "Aprobado", variant: "success" },
  AT_RISK: { label: "En riesgo", variant: "warning" },
  FAILED: { label: "Reprobado", variant: "danger" },
};

export const CUTOFF_STATUS_LABELS = { DRAFT: "Borrador", SUBMITTED: "Enviado" } as const;

export const GRADE_TYPE_LABELS: Record<string, string> = {
  WEIGHTED: "Ponderado por corte",
  CUMULATIVE: "Acumulativo por corte",
  PROGRESS: "Por avance",
};
export const SINGLE_GRADE_LABEL = "Nota única";

export interface IndicatorDefinition {
  key: WellbeingIndicatorKey;
  dimension: WellbeingDimension;
  title: string;
  hint: string;
}

/** F7 catalog: two indicators per dimension. */
export const INDICATORS: readonly IndicatorDefinition[] = [
  { key: "PHYSICAL_HEALTH", dimension: "WELLBEING", title: "Salud física y autocuidado", hint: "Hábitos de salud, descanso y autocuidado." },
  { key: "EMOTIONAL_SOCIAL", dimension: "WELLBEING", title: "Bienestar emocional y social", hint: "Estado emocional, relaciones y red de apoyo." },
  { key: "GOALS_MOTIVATION", dimension: "LIFE_PROJECT", title: "Definición de metas y motivación", hint: "Claridad de metas personales y académicas." },
  { key: "ACTION_PLAN", dimension: "LIFE_PROJECT", title: "Plan de acción para el futuro", hint: "Acciones, metas y próximos pasos del estudiante." },
];

export const DIMENSION_LABELS: Record<WellbeingDimension, string> = {
  WELLBEING: "Bienestar",
  LIFE_PROJECT: "Proyecto de vida",
};

export const LEVEL_LABELS: Record<WellbeingLevel, string> = { LOW: "Bajo", MEDIUM: "Medio", HIGH: "Alto" };

export const SCALE_LABELS = { LEVEL: "Bajo · Medio · Alto", NUMERIC: "1 a 5" } as const;

export const CORRECTION_REASON_LABELS: Record<WellbeingCorrectionReason, string> = {
  DATA_ENTRY_ERROR: "Error de digitación",
  WRONG_SCALE: "Escala equivocada",
  UPDATED_ASSESSMENT: "Valoración actualizada",
  OTHER: "Otro motivo",
};

/** Text limits of the backend contract. */
export const LIMITS = {
  notes: 1000,
  merits: 1000,
  observations: 2000,
  recommendations: 2000,
  reason: 500,
  languageLevel: 10,
} as const;
