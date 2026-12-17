import { parseNumber } from "../schemas/modelForm";
import {
  RISK_LEVELS,
  type ModelType, type RiskDimension, type RiskLevel, type RuleOperator, type VersionContent,
} from "../types/grading.types";

/**
 * Local simulator of the formula library of the functional design (section 4.4).
 * It never talks to the server: every result is an estimate for testing a draft.
 */

export interface SimulationInput {
  /** Grade per component (cumulative grade in CUMULATIVE and PROGRESS). Text as typed. */
  grades: string[];
  /** % of the period evaluated per component (PROGRESS only). */
  progress: string[];
  attendancePct: string;
  failedSubjects: string;
  englishGrade: string;
}

export type SimulationStatus = "APPROVED" | "FAILED" | "AT_RISK" | "ON_TRACK";
export type RuleResult = "PASS" | "FAIL" | "UNKNOWN";
export type PromotionOutcome = "MEETS" | "FAILS" | "DECISION";

export interface SimulationResult {
  /** `final` when every required component is loaded; `estimate` with partial data. */
  kind: "empty" | "estimate" | "final";
  grade: number | null;
  normalized: number | null;
  status: SimulationStatus | null;
  /** Formula applied, in plain Spanish. */
  formula: string;
  notes: string[];
  inputErrors: Record<string, string>;
  attendanceBelowMin: boolean | null;
  englishPassed: boolean | null;
  promotion: Array<{ index: number; result: RuleResult }>;
  promotionOutcome: PromotionOutcome | null;
  risk: Array<{ dimension: RiskDimension; level: RiskLevel | null; matched: number[]; evaluable: boolean }>;
}

export function emptySimulationInput(count: number): SimulationInput {
  return {
    grades: Array.from({ length: count }, () => ""),
    progress: Array.from({ length: count }, () => ""),
    attendancePct: "",
    failedSubjects: "",
    englishGrade: "",
  };
}

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

export function compare(left: number, operator: RuleOperator, right: number): boolean {
  const equal = Math.abs(left - right) < 1e-9;
  switch (operator) {
    case "<": return left < right && !equal;
    case "<=": return left < right || equal;
    case ">": return left > right && !equal;
    case ">=": return left > right || equal;
    case "=": return equal;
    case "!=": return !equal;
  }
}

const severity = (level: RiskLevel) => RISK_LEVELS.indexOf(level);
const text = (value: number) => String(value).replace(".", ",");

export function simulate(content: VersionContent, modelType: ModelType, input: SimulationInput): SimulationResult {
  const { scaleMin, scaleMax, decimals } = content;
  const inputErrors: Record<string, string> = {};
  const notes: string[] = [];

  /** Valid number inside [min, max] or null; records the error next to the input. */
  const read = (key: string, raw: string, min: number, max: number) => {
    const value = parseNumber(raw);
    if (value === null) return null;
    if (Number.isNaN(value) || value < min || value > max) {
      inputErrors[key] = `Entre ${text(min)} y ${text(max)}.`;
      return null;
    }
    return value;
  };

  const components = content.components;
  const grades = components.map((_, index) => read(`grade.${index}`, input.grades[index] ?? "", scaleMin, scaleMax));
  const loaded = grades.map((grade) => grade !== null);
  const requiredLoaded = components.every((component, index) => !component.required || loaded[index]);
  const anyLoaded = loaded.some(Boolean);

  let grade: number | null = null;
  let kind: SimulationResult["kind"] = "empty";
  let formula = "";

  if (modelType === "CUTOFFS" && content.cutoffConfig) {
    const { gradeType, missingCutoffPolicy, projectProgress } = content.cutoffConfig;

    if (gradeType === "WEIGHTED") {
      formula = "Nota final = Σ (nota × peso) ÷ 100. Con cortes pendientes: Σ (nota × peso) ÷ Σ pesos cargados.";
      const totalWeight = components.reduce((sum, component) => sum + (component.weightPct ?? 0), 0);
      if (Math.abs(totalWeight - 100) > 0.001) notes.push("Los pesos no suman 100 %; el resultado no es confiable hasta corregirlos.");
      let sum = 0;
      let loadedWeight = 0;
      components.forEach((component, index) => {
        const value = grades[index];
        if (value === null) return;
        sum += value * (component.weightPct ?? 0);
        loadedWeight += component.weightPct ?? 0;
      });
      if (anyLoaded) {
        kind = requiredLoaded ? "final" : "estimate";
        if (loaded.every(Boolean)) grade = sum / 100;
        else if (missingCutoffPolicy === "ZERO") {
          grade = sum / 100;
          notes.push("Los cortes sin nota cuentan como cero.");
        } else if (loadedWeight > 0) {
          grade = sum / loadedWeight;
          notes.push("Los cortes sin nota se excluyen del cálculo.");
        }
      }
    } else if (gradeType === "CUMULATIVE") {
      formula = "Nota final = nota acumulada del último corte cargado.";
      const last = grades.reduce<number>((found, value, index) => (value !== null ? index : found), -1);
      if (last >= 0) {
        if (grades.slice(0, last).some((value, index) => value === null && components[index].required)) {
          notes.push("Hay un corte anterior sin nota: no se puede saltar un corte.");
        }
        grade = grades[last];
        kind = last === components.length - 1 && requiredLoaded ? "final" : "estimate";
      }
    } else {
      formula = projectProgress
        ? "Nota estimada = nota acumulada ÷ (% de avance ÷ 100), proyectada sobre el total."
        : "Se informa la nota acumulada a la fecha, sin proyectar.";
      const progress = components.map((_, index) => read(`progress.${index}`, input.progress[index] ?? "", 0, 100));
      let last = -1;
      let previous = -1;
      components.forEach((_, index) => {
        const pct = progress[index];
        if (pct === null || grades[index] === null) return;
        if (pct <= previous) inputErrors[`progress.${index}`] = "El avance debe ser creciente.";
        previous = pct;
        last = index;
      });
      if (last >= 0) {
        const pct = progress[last] ?? 0;
        const accumulated = grades[last] ?? 0;
        if (pct >= 100) {
          grade = accumulated;
          kind = "final";
        } else {
          kind = "estimate";
          if (projectProgress && pct > 0) {
            const projected = accumulated / (pct / 100);
            if (projected > scaleMax) notes.push("La proyección supera la escala; se muestra el máximo.");
            grade = Math.min(projected, scaleMax);
          } else grade = accumulated;
        }
      }
    }
  } else if (content.singleGradeConfig) {
    const { mode, averageType } = content.singleGradeConfig;
    if (mode === "DIRECT") {
      formula = "Nota final = nota definitiva del periodo.";
      grade = grades[0] ?? null;
      kind = grade === null ? "empty" : "final";
    } else if (averageType === "WEIGHTED") {
      formula = "Nota final = Σ (nota × peso) ÷ Σ pesos de las notas cargadas.";
      let sum = 0;
      let weight = 0;
      components.forEach((component, index) => {
        const value = grades[index];
        if (value === null) return;
        sum += value * (component.weightPct ?? 0);
        weight += component.weightPct ?? 0;
      });
      if (anyLoaded && weight > 0) {
        grade = sum / weight;
        kind = requiredLoaded ? "final" : "estimate";
      }
    } else {
      formula = "Nota final = promedio simple de las notas cargadas.";
      const values = grades.filter((value): value is number => value !== null);
      if (values.length) {
        grade = values.reduce((sum, value) => sum + value, 0) / values.length;
        kind = requiredLoaded ? "final" : "estimate";
      }
    }
  }

  if (grade !== null) grade = round(grade, decimals);
  const normalized = grade === null || scaleMax === scaleMin
    ? null
    : round(((grade - scaleMin) / (scaleMax - scaleMin)) * 100, 2);

  const attendance = content.tracksAttendance ? read("attendancePct", input.attendancePct, 0, 100) : null;
  let failed = content.tracksFailedSubjects ? read("failedSubjects", input.failedSubjects, 0, 99) : null;
  if (failed !== null && !Number.isInteger(failed)) {
    inputErrors.failedSubjects = "Escribe un número entero.";
    failed = null;
  }
  const english = content.englishMode !== "NOT_APPLICABLE" ? read("englishGrade", input.englishGrade, scaleMin, scaleMax) : null;

  const attendanceBelowMin = attendance !== null && content.minAttendancePct !== null ? attendance < content.minAttendancePct : null;
  const englishPassed = english !== null && content.englishPassingGrade !== null ? english >= content.englishPassingGrade : null;

  let status: SimulationStatus | null = null;
  if (grade !== null && kind === "final") {
    const failedOk = content.maxFailedSubjects === null || failed === null || failed <= content.maxFailedSubjects;
    status = grade >= content.passingGrade && failedOk ? "APPROVED" : "FAILED";
  } else if (grade !== null) {
    status = content.riskThreshold !== null && grade < content.riskThreshold ? "AT_RISK" : "ON_TRACK";
  }

  const indicators: Record<string, number | null> = {
    finalGrade: kind === "final" ? grade : null,
    estimatedGrade: grade,
    normalizedGrade: normalized,
    failedSubjects: failed,
    attendancePct: attendance,
    englishGrade: english,
  };
  const evaluate = (indicator: string, operator: RuleOperator, value: number): RuleResult => {
    const current = indicators[indicator];
    if (current === null || current === undefined) return "UNKNOWN";
    return compare(current, operator, value) ? "PASS" : "FAIL";
  };

  const promotion = content.promotionRules.map((rule, index) => ({ index, result: evaluate(rule.indicator, rule.operator, rule.value) }));
  let promotionOutcome: PromotionOutcome | null = null;
  if (kind === "final" && promotion.length) {
    const blockingFail = promotion.some(({ index, result }) => result === "FAIL" && content.promotionRules[index].blocking);
    const doubtful = promotion.some(({ result }) => result !== "PASS");
    promotionOutcome = blockingFail ? "FAILS" : doubtful ? "DECISION" : "MEETS";
  }

  const dimensions = [...new Set(content.riskRules.map((rule) => rule.dimension))];
  const risk = dimensions.map((dimension) => {
    let level: RiskLevel | null = null;
    let evaluable = false;
    const matched: number[] = [];
    content.riskRules.forEach((rule, index) => {
      if (rule.dimension !== dimension) return;
      const current = indicators[rule.indicator];
      if (current === null || current === undefined) return;
      evaluable = true;
      // A risk rule fires when its condition holds for the current value; the worst level wins.
      if (compare(current, rule.operator, rule.value)) {
        matched.push(index);
        if (level === null || severity(rule.level) > severity(level)) level = rule.level;
      }
    });
    return { dimension, level: level as RiskLevel | null, matched, evaluable };
  });

  return {
    kind, grade, normalized, status, formula, notes, inputErrors,
    attendanceBelowMin, englishPassed, promotion, promotionOutcome, risk,
  };
}
