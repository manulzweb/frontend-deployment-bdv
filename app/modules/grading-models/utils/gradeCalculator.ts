import type {
  AcademicOutcome,
  CutoffGradeType,
  GradingModelComponent,
  AverageType,
  MissingCutoffPolicy,
  ModelType,
  SingleGradeMode,
} from "../types/gradingModel.types";

export interface GradeSimulationConfig {
  modelType: ModelType;
  gradeType: CutoffGradeType;
  missingCutoffPolicy: MissingCutoffPolicy;
  scaleMin: number;
  scaleMax: number;
  decimals: number;
  passingGrade: number;
  riskThreshold: number;
  components: GradingModelComponent[];
  /** SINGLE_GRADE only; AVERAGE grades are entered one by one, like cutoffs. */
  singleGradeMode?: SingleGradeMode;
  averageType?: AverageType;
}

/** True when the simulator asks for one grade per component instead of a single grade. */
export function usesComponentScores(config: GradeSimulationConfig): boolean {
  return config.modelType === "CUTOFFS" || config.singleGradeMode === "AVERAGE";
}

/** Weights count only for weighted cutoffs or a weighted average (backend rule). */
function weightsApply(config: GradeSimulationConfig): boolean {
  return config.modelType === "CUTOFFS"
    ? config.gradeType === "WEIGHTED"
    : config.averageType === "WEIGHTED";
}

export interface CutScoreInput {
  position: number;
  value: number | null;
}

export interface GradeSimulationResult {
  estimatedGrade: number | null;
  finalGrade: number | null;
  outcome: AcademicOutcome | null;
  reportedCount: number;
  totalCount: number;
}

export function roundToDecimals(value: number, decimals: number): number {
  const safeDecimals = Math.max(0, Math.min(4, Math.trunc(decimals)));
  const factor = 10 ** safeDecimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function resolveOutcome(
  estimatedGrade: number | null,
  finalGrade: number | null,
  passingGrade: number,
  riskThreshold: number | null | undefined,
): AcademicOutcome | null {
  if (finalGrade === null) {
    if (
      estimatedGrade !== null &&
      riskThreshold != null &&
      estimatedGrade < riskThreshold
    ) {
      return "AT_RISK";
    }
    return null;
  }

  return finalGrade < passingGrade ? "FAILED" : "PASSED";
}

function isValidScoreInRange(
  value: number | null,
  min: number,
  max: number,
): value is number {
  return (
    value !== null &&
    Number.isFinite(value) &&
    value >= 0 &&
    value >= min &&
    value <= max
  );
}

function progressPctToScale(
  pct: number,
  scaleMin: number,
  scaleMax: number,
): number {
  const clamped = Math.max(0, Math.min(100, pct));
  return scaleMin + (clamped / 100) * (scaleMax - scaleMin);
}

/**
 * Computes estimated grade (NE), rounded final grade (NF), and academic
 * outcome for the grading model simulator.
 */
export function simulateGrades(
  config: GradeSimulationConfig,
  cutScores: CutScoreInput[],
  singleGrade: number | null,
): GradeSimulationResult {
  const {
    modelType,
    gradeType,
    missingCutoffPolicy,
    scaleMin,
    scaleMax,
    decimals,
    passingGrade,
    riskThreshold,
    components,
  } = config;

  if (!usesComponentScores(config)) {
    if (!isValidScoreInRange(singleGrade, scaleMin, scaleMax)) {
      return {
        estimatedGrade: null,
        finalGrade: null,
        outcome: null,
        reportedCount: 0,
        totalCount: 1,
      };
    }

    const finalGrade = roundToDecimals(singleGrade, decimals);
    const estimatedGrade = finalGrade;
    return {
      estimatedGrade,
      finalGrade,
      outcome: resolveOutcome(
        estimatedGrade,
        finalGrade,
        passingGrade,
        riskThreshold,
      ),
      reportedCount: 1,
      totalCount: 1,
    };
  }

  const scoreByPosition = new Map<number, number | null>(
    cutScores.map((item) => [item.position, item.value]),
  );

  const isCutoffs = modelType === "CUTOFFS";
  const isProgress = isCutoffs && gradeType === "PROGRESS";
  const weighted = weightsApply(config);
  const items = components.map((component) => {
    const rawValue = scoreByPosition.get(component.position) ?? null;
    const normalizedScore = isValidScoreInRange(
      rawValue,
      isProgress ? 0 : scaleMin,
      isProgress ? 100 : scaleMax,
    )
      ? isProgress
        ? progressPctToScale(rawValue, scaleMin, scaleMax)
        : rawValue
      : null;

    return {
      weight: weighted ? Math.max(0, Number(component.weightPct) || 0) : 0,
      required: Boolean(component.required),
      score: normalizedScore,
    };
  });

  const reportedItems = items.filter((item) => item.score !== null);
  const totalCount = items.length;
  const reportedCount = reportedItems.length;

  if (reportedCount === 0 || totalCount === 0) {
    return {
      estimatedGrade: null,
      finalGrade: null,
      outcome: null,
      reportedCount,
      totalCount,
    };
  }

  // M2: each cutoff already carries the grade accumulated so far, so the last
  // reported cutoff is the estimate and the last cutoff is the final grade.
  if (isCutoffs && gradeType === "CUMULATIVE") {
    const lastReported = reportedItems[reportedItems.length - 1].score ?? 0;
    const hasMissingRequired = items.some((item) => item.required && item.score === null);
    const last = items[items.length - 1].score;
    const estimatedGrade = roundToDecimals(lastReported, decimals);
    const finalGrade =
      !hasMissingRequired && last !== null ? roundToDecimals(last, decimals) : null;
    return {
      estimatedGrade,
      finalGrade,
      outcome: resolveOutcome(estimatedGrade, finalGrade, passingGrade, riskThreshold),
      reportedCount,
      totalCount,
    };
  }

  const totalWeight = items.reduce((acc, item) => acc + item.weight, 0);
  const useWeights = totalWeight > 0;

  let estimatedRaw: number;
  if (useWeights) {
    const reportedWeight = reportedItems.reduce(
      (acc, item) => acc + item.weight,
      0,
    );
    estimatedRaw =
      reportedWeight > 0
        ? reportedItems.reduce(
            (acc, item) => acc + (item.score ?? 0) * item.weight,
            0,
          ) / reportedWeight
        : reportedItems.reduce((acc, item) => acc + (item.score ?? 0), 0) /
          reportedCount;
  } else {
    estimatedRaw =
      reportedItems.reduce((acc, item) => acc + (item.score ?? 0), 0) /
      reportedCount;
  }

  const hasMissingRequired = items.some(
    (item) => item.required && item.score === null,
  );

  const estimatedGrade = roundToDecimals(estimatedRaw, decimals);

  let finalGrade: number | null = null;
  if (!hasMissingRequired) {
    let finalRaw: number;
    if (missingCutoffPolicy === "EXCLUDE") {
      finalRaw = estimatedRaw;
    } else {
      // Missing optional cuts count as 0 under the ZERO policy.
      if (useWeights) {
        finalRaw =
          items.reduce((acc, item) => acc + (item.score ?? 0) * item.weight, 0) /
          totalWeight;
      } else {
        finalRaw =
          items.reduce((acc, item) => acc + (item.score ?? 0), 0) / totalCount;
      }
    }
    finalGrade = roundToDecimals(finalRaw, decimals);
  }

  return {
    estimatedGrade,
    finalGrade,
    outcome: resolveOutcome(
      estimatedGrade,
      finalGrade,
      passingGrade,
      riskThreshold,
    ),
    reportedCount,
    totalCount,
  };
}
