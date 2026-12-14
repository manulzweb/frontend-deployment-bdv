export type ModelType = "CUTOFFS" | "SINGLE_GRADE";

export type CutoffGradeType = "WEIGHTED" | "ACCUMULATED" | "PROGRESS_PCT";

export type MissingCutoffPolicy = "EXCLUDE" | "ZERO";

export type Periodicity = "SEMIANNUAL" | "ANNUAL" | "QUARTERLY";

export type EnglishMode = "NOT_APPLICABLE" | "PASS_FAIL" | "GRADED";

export type VersionStatus = "DRAFT" | "PUBLISHED";

export type AcademicOutcome = "PASSED" | "FAILED" | "AT_RISK";

export interface GradingModelComponent {
  id?: string;
  position: number;
  name: string;
  weightPct: number;
  required: boolean;
}

export interface GradingModelVersionFormValues {
  code: string;
  name: string;
  modelType: ModelType;
  gradeType: CutoffGradeType;
  projectProgress: boolean | null;
  missingCutoffPolicy: MissingCutoffPolicy;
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
  fromPeriodId: string;
  programId: string | null;
  status: VersionStatus;
}

export interface GradingModelVersion extends GradingModelVersionFormValues {
  id: string;
  gradingModelId?: string;
  institutionId?: string;
  versionNumber?: number;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string | null;
}

export interface PublishGradingModelPayload {
  fromPeriodId: string;
  programId: string | null;
}
