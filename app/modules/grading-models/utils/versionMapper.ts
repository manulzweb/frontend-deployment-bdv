import type {
  CreateGradingModelPayload,
  GradingModelVersion,
  GradingModelVersionFormValues,
  VersionContent,
} from "../types/gradingModel.types";

export const DEFAULT_FORM_VALUES: GradingModelVersionFormValues = {
  code: "",
  name: "",
  modelType: "CUTOFFS",
  gradeType: "WEIGHTED",
  projectProgress: null,
  missingCutoffPolicy: "EXCLUDE",
  singleGradeMode: "DIRECT",
  averageType: "SIMPLE",
  scaleMin: 0,
  scaleMax: 5,
  decimals: 1,
  passingGrade: 3,
  riskThreshold: 3.4,
  periodicity: "SEMIANNUAL",
  tracksAttendance: false,
  minAttendancePct: null,
  englishMode: "NOT_APPLICABLE",
  englishPassingGrade: null,
  tracksMerits: false,
  tracksFailedSubjects: false,
  maxFailedSubjects: null,
  components: [
    { position: 1, name: "Corte 1", weightPct: 30, required: true },
    { position: 2, name: "Corte 2", weightPct: 30, required: true },
    { position: 3, name: "Corte 3", weightPct: 40, required: true },
  ],
  fromPeriodId: "",
  programId: null,
};

/** The only grade of a DIRECT single-grade model. */
const DIRECT_COMPONENT = { name: "Nota definitiva", weightPct: null, required: true };

/** True when the components carry weights (backend rule `usesWeights`). */
export function usesWeights(values: GradingModelVersionFormValues): boolean {
  return values.modelType === "CUTOFFS"
    ? values.gradeType === "WEIGHTED"
    : values.singleGradeMode === "AVERAGE" && values.averageType === "WEIGHTED";
}

/** True when the form edits a list of cutoffs or grades. */
export function hasComponentList(values: GradingModelVersionFormValues): boolean {
  return values.modelType === "CUTOFFS" || values.singleGradeMode === "AVERAGE";
}

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

/** Form → body of `PATCH /grading-model-versions/:id` (and of the create). */
export function toVersionContent(values: GradingModelVersionFormValues): VersionContent {
  const weighted = usesWeights(values);
  const isCutoffs = values.modelType === "CUTOFFS";
  const components = hasComponentList(values)
    ? values.components.map((item) => ({
        name: item.name.trim(),
        weightPct: weighted ? Number(item.weightPct) : null,
        required: Boolean(item.required),
      }))
    : [DIRECT_COMPONENT];

  return {
    scaleMin: Number(values.scaleMin),
    scaleMax: Number(values.scaleMax),
    decimals: Number(values.decimals),
    passingGrade: Number(values.passingGrade),
    riskThreshold: numberOrNull(values.riskThreshold),
    periodicity: values.periodicity,
    tracksAttendance: values.tracksAttendance,
    minAttendancePct: values.tracksAttendance ? numberOrNull(values.minAttendancePct) : null,
    englishMode: values.englishMode,
    englishPassingGrade: values.englishMode !== "NOT_APPLICABLE" ? numberOrNull(values.englishPassingGrade) : null,
    tracksMerits: values.tracksMerits,
    tracksFailedSubjects: values.tracksFailedSubjects,
    maxFailedSubjects: values.tracksFailedSubjects ? numberOrNull(values.maxFailedSubjects) : null,
    cutoffConfig: isCutoffs
      ? {
          gradeType: values.gradeType,
          // The backend wants it only for PROGRESS (and then true or false).
          projectProgress: values.gradeType === "PROGRESS" ? Boolean(values.projectProgress) : null,
          missingCutoffPolicy: values.missingCutoffPolicy,
        }
      : null,
    singleGradeConfig: isCutoffs
      ? null
      : {
          mode: values.singleGradeMode,
          averageType: values.singleGradeMode === "AVERAGE" ? values.averageType : null,
        },
    components,
  };
}

/** Form → body of `POST /grading-models`. */
export function toCreatePayload(values: GradingModelVersionFormValues): CreateGradingModelPayload {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    modelType: values.modelType,
    ...toVersionContent(values),
  };
}

/** `GET /grading-model-versions/:id` → form. */
export function toFormValues(version: GradingModelVersion): GradingModelVersionFormValues {
  const single = version.singleGradeConfig;
  const cutoff = version.cutoffConfig;
  return {
    ...DEFAULT_FORM_VALUES,
    code: version.model.code,
    name: version.model.name,
    modelType: version.model.modelType,
    gradeType: cutoff?.gradeType ?? "WEIGHTED",
    projectProgress: cutoff?.projectProgress ?? null,
    missingCutoffPolicy: cutoff?.missingCutoffPolicy ?? "EXCLUDE",
    singleGradeMode: single?.mode ?? "DIRECT",
    averageType: single?.averageType ?? "SIMPLE",
    scaleMin: Number(version.scaleMin),
    scaleMax: Number(version.scaleMax),
    decimals: version.decimals,
    passingGrade: Number(version.passingGrade),
    riskThreshold: version.riskThreshold === null ? DEFAULT_FORM_VALUES.riskThreshold : Number(version.riskThreshold),
    periodicity: version.periodicity,
    tracksAttendance: version.tracksAttendance,
    minAttendancePct: numberOrNull(version.minAttendancePct),
    englishMode: version.englishMode,
    englishPassingGrade: numberOrNull(version.englishPassingGrade),
    tracksMerits: version.tracksMerits,
    tracksFailedSubjects: version.tracksFailedSubjects,
    maxFailedSubjects: numberOrNull(version.maxFailedSubjects),
    components: [...version.components]
      .sort((a, b) => a.position - b.position)
      .map((item, index) => ({
        id: item.id,
        position: index + 1,
        name: item.name,
        weightPct: Number(item.weightPct ?? 0),
        required: item.required,
      })),
  };
}
