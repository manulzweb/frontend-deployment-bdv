import type { RiskLevel } from "~/modules/students/types/student.types";
import type { FollowUpFormValues, FollowUpTab } from "../types/followUp.types";

export const FOLLOW_UP_TABS: { id: FollowUpTab; label: string }[] = [
  { id: "academic", label: "Académico" },
  { id: "wellbeing", label: "Bienestar" },
  { id: "lifeProject", label: "Proyecto de vida" },
  { id: "summary", label: "Resumen" },
];

/** Options of an indicator rating; "Sin información" means not evaluated and does not count. */
export const RATING_OPTIONS: { value: RiskLevel; label: string }[] = [
  { value: "minimal", label: "Mínimo" },
  { value: "low", label: "Bajo" },
  { value: "moderate", label: "Moderado" },
  { value: "high", label: "Alto" },
  { value: "none", label: "Sin información" },
];

export interface IndicatorDefinition {
  key: string;
  title: string;
  hint: string;
}

export const WELLBEING_INDICATORS = [
  { key: "physicalHealth", title: "Salud física y autocuidado", hint: "Hábitos de salud, descanso y autocuidado." },
  { key: "emotionalSocial", title: "Bienestar emocional y social", hint: "Estado emocional, relaciones y red de apoyo." },
] as const satisfies readonly IndicatorDefinition[];

export const LIFE_PROJECT_INDICATORS = [
  { key: "goalsMotivation", title: "Definición de metas y motivación", hint: "Claridad de metas personales y académicas." },
  { key: "futurePlan", title: "Plan de acción para el futuro", hint: "Acciones, metas y próximos pasos del estudiante." },
] as const satisfies readonly IndicatorDefinition[];

/** Model type labels (`GradingModelType` + `CutoffGradeType` of the backend). */
export const CUTOFF_TYPE_LABELS: Record<string, string> = {
  WEIGHTED: "Ponderado por corte",
  CUMULATIVE: "Acumulativo por corte",
  PROGRESS: "Por avance",
};
export const SINGLE_GRADE_LABEL = "Nota única";

export const OBSERVATION_MAX = 1000;

/** Value of `cutoffPosition` for the final grade of the period ("Nota final"). */
export const FINAL_MOMENT = "final";

const emptyIndicator = { rating: "" as const, observation: "" };

export const EMPTY_FOLLOW_UP: FollowUpFormValues = {
  periodId: "",
  cutoffPosition: "",
  grade: "",
  attendance: "",
  failedSubjects: "",
  cutoffDate: "",
  academicObservation: "",
  wellbeing: { physicalHealth: emptyIndicator, emotionalSocial: emptyIndicator },
  lifeProject: { goalsMotivation: emptyIndicator, futurePlan: emptyIndicator },
  recommendations: "",
};
