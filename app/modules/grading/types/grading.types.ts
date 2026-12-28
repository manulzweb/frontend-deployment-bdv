/** Contracts of `/grading-models`, `/grading-model-versions`, `/grading-model-templates` and IES assignments (HU-03). */

export const MODEL_TYPES = ["SINGLE_GRADE", "CUTOFFS"] as const;
export type ModelType = (typeof MODEL_TYPES)[number];

export const VERSION_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export type VersionStatus = (typeof VERSION_STATUSES)[number];

export const PERIODICITIES = ["SEMIANNUAL", "QUARTERLY", "FOUR_MONTH", "ANNUAL"] as const;
export type Periodicity = (typeof PERIODICITIES)[number];

export const ENGLISH_MODES = ["NOT_APPLICABLE", "CURRICULAR", "EXTRACURRICULAR"] as const;
export type EnglishMode = (typeof ENGLISH_MODES)[number];

export const GRADE_TYPES = ["WEIGHTED", "CUMULATIVE", "PROGRESS"] as const;
export type GradeType = (typeof GRADE_TYPES)[number];

export const MISSING_CUTOFF_POLICIES = ["EXCLUDE", "ZERO"] as const;
export type MissingCutoffPolicy = (typeof MISSING_CUTOFF_POLICIES)[number];

export const SINGLE_MODES = ["DIRECT", "AVERAGE"] as const;
export type SingleMode = (typeof SINGLE_MODES)[number];

export const AVERAGE_TYPES = ["SIMPLE", "WEIGHTED"] as const;
export type AverageType = (typeof AVERAGE_TYPES)[number];

export const OPERATORS = ["<", "<=", ">", ">=", "=", "!="] as const;
export type RuleOperator = (typeof OPERATORS)[number];

export const RISK_DIMENSIONS = ["ACADEMIC", "WELLBEING", "LIFE_PROJECT", "CONDONATION", "OVERALL"] as const;
export type RiskDimension = (typeof RISK_DIMENSIONS)[number];

export const RISK_LEVELS = ["NO_DATA", "MINIMAL", "LOW", "MODERATE", "HIGH"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export interface CutoffConfig {
  gradeType: GradeType;
  projectProgress: boolean | null;
  missingCutoffPolicy: MissingCutoffPolicy;
}

export interface SingleGradeConfig {
  mode: SingleMode;
  averageType?: AverageType | null;
}

export interface ComponentPayload {
  name: string;
  weightPct: number | null;
  required: boolean;
}

export interface PromotionRulePayload {
  indicator: string;
  operator: RuleOperator;
  value: number;
  blocking: boolean;
}

export interface RiskRulePayload {
  dimension: RiskDimension;
  indicator: string;
  operator: RuleOperator;
  value: number;
  level: RiskLevel;
  weight: number | null;
}

/** Version content shared by create, PATCH and the template body. */
export interface VersionContent {
  scaleMin: number;
  scaleMax: number;
  decimals: number;
  passingGrade: number;
  riskThreshold: number | null;
  periodicity: Periodicity;
  tracksAttendance: boolean;
  minAttendancePct: number | null;
  englishMode: EnglishMode;
  englishPassingGrade: number | null;
  tracksMerits: boolean;
  tracksFailedSubjects: boolean;
  maxFailedSubjects: number | null;
  cutoffConfig: CutoffConfig | null;
  singleGradeConfig: SingleGradeConfig | null;
  components: ComponentPayload[];
  promotionRules: PromotionRulePayload[];
  riskRules: RiskRulePayload[];
}

/** Body of `PATCH /grading-model-versions/:id` (no code, name or type). */
export type UpdateVersionPayload = VersionContent;

/** Body of `POST /grading-models` (also the `body` of a template). */
export interface CreateModelPayload extends VersionContent {
  code: string;
  name: string;
  modelType: ModelType;
}

export interface VersionSummary {
  id: string;
  version: number;
  status: VersionStatus;
  publishedAt: string | null;
  createdAt: string;
}

export interface GradingModel {
  id: string;
  code: string;
  name: string;
  modelType: ModelType;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  versions: VersionSummary[];
}

export interface GradingModelVersion extends VersionContent {
  id: string;
  model: Omit<GradingModel, "versions">;
  version: number;
  sourceVersionId: string | null;
  status: VersionStatus;
  publishedById: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  components: Array<ComponentPayload & { id: string; position: number }>;
  promotionRules: Array<PromotionRulePayload & { id: string }>;
  riskRules: Array<RiskRulePayload & { id: string }>;
}

export interface GradingTemplate {
  key: string;
  title: string;
  description: string;
  body: CreateModelPayload;
}

export interface GradingAssignment {
  id: string;
  iesId: string;
  programId: string | null;
  versionId: string;
  fromPeriodId: string;
  toPeriodId: string | null;
  reason: string | null;
  registeredById: string;
  registeredAt: string;
}

/** Body of `POST /ies/:iesId/grading-model-assignments`. */
export interface AssignmentPayload {
  gradedRecords?: "KEEP" | "REQUEST_REVIEW";
  versionId: string;
  fromPeriodId: string;
  programId: string | null;
  reason: string | null;
}

export interface ModelFilters {
  search?: string;
  modelType?: ModelType;
  page?: number;
  limit?: number;
}

/** Minimal academic period needed to choose the validity start. */
export interface PeriodOption {
  id: string;
  code: string;
  startDate: string;
  endDate: string;
  status: "SCHEDULED" | "OPEN" | "CLOSED";
}

export interface ProgramOption {
  id: string;
  name: string;
  active: boolean;
}
