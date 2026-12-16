import type { RiskLevel } from "~/modules/students/types/student.types";

/** Tabs of the follow-up form, in the order "Continuar" walks them. */
export type FollowUpTab = "academic" | "wellbeing" | "lifeProject" | "summary";

/** One cutoff (or grade) of the grading model, as `GET /grading-model-versions/:id` returns it. */
export interface GradingComponent {
  name: string;
  /** Only weighted models have weights. */
  weightPct: number | null;
  required: boolean;
  position: number;
}

/** The parts of the published grading model version that the form needs. */
export interface GradingModelContext {
  versionId: string;
  modelName: string;
  /** Spanish label of the model type (e.g. "Ponderado por corte"). */
  modelLabel: string;
  /** `true` for models graded by cutoffs; `false` for single-grade models. */
  isCutoffModel: boolean;
  scaleMin: number;
  scaleMax: number;
  decimals: number;
  passingGrade: number;
  riskThreshold: number | null;
  tracksAttendance: boolean;
  minAttendancePct: number | null;
  tracksFailedSubjects: boolean;
  maxFailedSubjects: number | null;
  components: GradingComponent[];
}

/** An observed indicator: a level and an optional note. `none` = not evaluated. */
export interface IndicatorValues {
  rating: RiskLevel | "";
  observation: string;
}

export interface FollowUpFormValues {
  periodId: string;
  /** Position of the selected cutoff as a string, or `FINAL_MOMENT` for the final grade. */
  cutoffPosition: string;
  grade: string;
  attendance: string;
  failedSubjects: string;
  /** `YYYY-MM-DD`. */
  cutoffDate: string;
  academicObservation: string;
  wellbeing: {
    physicalHealth: IndicatorValues;
    emotionalSocial: IndicatorValues;
  };
  lifeProject: {
    goalsMotivation: IndicatorValues;
    futurePlan: IndicatorValues;
  };
  recommendations: string;
}

/**
 * Body for the follow-up endpoint. Not in the backend contract yet (F4 has no
 * endpoint); shaped from the functional design so it can be adjusted later.
 */
export interface FollowUpPayload {
  beneficiaryId: string;
  periodId: string;
  gradingModelVersionId: string;
  /** `null` when the follow-up records the final grade of the period. */
  cutoffPosition: number | null;
  grade: number;
  attendancePct: number | null;
  failedSubjects: number | null;
  cutoffDate: string;
  academicObservation: string | null;
  wellbeing: Record<string, { level: RiskLevel; observation: string | null }>;
  lifeProject: Record<string, { level: RiskLevel; observation: string | null }>;
  recommendations: string | null;
}
