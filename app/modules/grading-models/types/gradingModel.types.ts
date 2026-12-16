/**
 * Types of HU-03 after the backend contract (bdv-backend `develop`,
 * src/modules/grading-models/schemas). The form keeps Leonardo's flat shape;
 * `utils/versionMapper.ts` converts it to and from the API.
 */
export type ModelType = "CUTOFFS" | "SINGLE_GRADE";

export type CutoffGradeType = "WEIGHTED" | "CUMULATIVE" | "PROGRESS";

export type SingleGradeMode = "DIRECT" | "AVERAGE";

export type AverageType = "SIMPLE" | "WEIGHTED";

export type MissingCutoffPolicy = "EXCLUDE" | "ZERO";

export type Periodicity = "SEMIANNUAL" | "QUARTERLY" | "FOUR_MONTH" | "ANNUAL";

export type EnglishMode = "NOT_APPLICABLE" | "CURRICULAR" | "EXTRACURRICULAR";

export type VersionStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export type AcademicOutcome = "PASSED" | "FAILED" | "AT_RISK";

export interface GradingModelComponent {
  id?: string;
  position: number;
  name: string;
  weightPct: number;
  required: boolean;
}

/** Values of the configurator form. */
export interface GradingModelVersionFormValues {
  code: string;
  name: string;
  modelType: ModelType;
  /** CUTOFFS only. */
  gradeType: CutoffGradeType;
  projectProgress: boolean | null;
  missingCutoffPolicy: MissingCutoffPolicy;
  /** SINGLE_GRADE only. */
  singleGradeMode: SingleGradeMode;
  averageType: AverageType;
  scaleMin: number;
  scaleMax: number;
  decimals: number;
  passingGrade: number;
  riskThreshold: number;
  periodicity: Periodicity;
  tracksAttendance: boolean;
  minAttendancePct: number | null;
  englishMode: EnglishMode;
  englishPassingGrade: number | null;
  tracksMerits: boolean;
  tracksFailedSubjects: boolean;
  maxFailedSubjects: number | null;
  components: GradingModelComponent[];
  /** Assignment to the IES: the period from which the version is in force. */
  fromPeriodId: string;
  programId: string | null;
}

// ---------- API ----------

/** Body shared by `POST /grading-models` and `PATCH /grading-model-versions/:id`. */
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
  cutoffConfig: {
    gradeType: CutoffGradeType;
    projectProgress: boolean | null;
    missingCutoffPolicy: MissingCutoffPolicy;
  } | null;
  singleGradeConfig: { mode: SingleGradeMode; averageType: AverageType | null } | null;
  components: { name: string; weightPct: number | null; required: boolean }[];
}

export interface CreateGradingModelPayload extends VersionContent {
  code: string;
  name: string;
  modelType: ModelType;
}

export interface GradingModelHeader {
  id: string;
  code: string;
  name: string;
  modelType: ModelType;
  active: boolean;
}

export interface VersionSummary {
  id: string;
  version: number;
  status: VersionStatus;
  publishedAt: string | null;
  createdAt: string;
}

/** Item of `GET /grading-models` and answer of `POST /grading-models`. */
export interface GradingModel extends GradingModelHeader {
  versions: VersionSummary[];
}

/** Answer of `GET /grading-model-versions/:id`. */
export interface GradingModelVersion extends Omit<VersionContent, "components"> {
  id: string;
  model: GradingModelHeader;
  version: number;
  status: VersionStatus;
  publishedAt: string | null;
  components: { id: string; position: number; name: string; weightPct: number | null; required: boolean }[];
}

/** `POST /ies/:iesId/grading-model-assignments`. */
export interface CreateAssignmentPayload {
  versionId: string;
  fromPeriodId: string;
  programId: string | null;
  reason: string | null;
}

export interface GradingModelAssignment {
  id: string;
  iesId: string;
  programId: string | null;
  versionId: string;
  fromPeriodId: string;
  /** Null while it is in force. */
  toPeriodId: string | null;
  reason: string | null;
  registeredAt: string;
}
