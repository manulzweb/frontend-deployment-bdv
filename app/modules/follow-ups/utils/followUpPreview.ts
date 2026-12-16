import type { RiskLevel } from "~/modules/students/types/student.types";
import { FINAL_MOMENT } from "../constants/followUp";
import type { GradingComponent, GradingModelContext, IndicatorValues } from "../types/followUp.types";

/** Severity order of the levels; `none` never wins over an evaluated level. */
const SEVERITY: Record<RiskLevel, number> = { none: -1, minimal: 0, low: 1, moderate: 2, high: 3 };

/** Parses a number typed with a comma or a dot ("3,25" → 3.25); `null` if empty or invalid. */
export function parseDecimal(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "" || !/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}

/** Formats a grade with the model's decimals and a comma: 3.25 → "3,25". */
export function formatGrade(value: number, decimals: number): string {
  return value.toLocaleString("es-CO", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function worstLevel(levels: RiskLevel[]): RiskLevel {
  return levels.reduce<RiskLevel>((worst, level) => (SEVERITY[level] > SEVERITY[worst] ? level : worst), "none");
}

/** Level of a dimension from its indicators: the worst evaluated one. */
export function dimensionLevel(indicators: IndicatorValues[]): RiskLevel {
  return worstLevel(indicators.map((item) => (item.rating === "" ? "none" : item.rating)));
}

export function evaluatedCount(indicators: IndicatorValues[]): number {
  return indicators.filter((item) => item.rating !== "" && item.rating !== "none").length;
}

/**
 * Preview of the academic risk with the model's thresholds. The backend risk
 * engine has the final word; this only guides the operator while typing.
 */
export function academicRisk(
  model: GradingModelContext,
  input: { grade: number | null; attendance: number | null; failedSubjects: number | null },
): RiskLevel {
  if (input.grade === null) return "none";
  const levels: RiskLevel[] = [];
  if (input.grade < model.passingGrade) levels.push("high");
  else if (model.riskThreshold !== null && input.grade < model.riskThreshold) levels.push("moderate");
  else levels.push("low");
  if (model.tracksAttendance && model.minAttendancePct !== null && input.attendance !== null && input.attendance < model.minAttendancePct) {
    levels.push("high");
  }
  if (model.tracksFailedSubjects && model.maxFailedSubjects !== null && input.failedSubjects !== null && input.failedSubjects > model.maxFailedSubjects) {
    levels.push("high");
  }
  return worstLevel(levels);
}

/**
 * Spanish name of a cutoff, by position: the backend stores free-text names
 * (often in English, e.g. "First cutoff"), so the UI numbers them itself.
 */
export function componentLabel(model: GradingModelContext, component: GradingComponent): string {
  if (model.isCutoffModel) return `Corte ${component.position}`;
  return model.components.length === 1 ? "Nota" : `Nota ${component.position}`;
}

/** Name of the selected evaluative moment: "Corte 2", "Nota final"… */
export function momentLabel(model: GradingModelContext, value: string): string | null {
  if (value === FINAL_MOMENT) return "Nota final";
  const component = model.components.find((item) => String(item.position) === value);
  return component ? componentLabel(model, component) : null;
}

/** Share of the semester covered up to the selected moment (weighted models only); the final grade is 100 %. */
export function semesterProgress(model: GradingModelContext, value: string): number | null {
  if (value === FINAL_MOMENT) return 100;
  const position = Number(value);
  if (!Number.isInteger(position) || position < 1) return null;
  if (model.components.some((component) => component.weightPct === null)) return null;
  return model.components
    .filter((component) => component.position <= position)
    .reduce((total, component) => total + (component.weightPct ?? 0), 0);
}

/** Today in Colombia (`America/Bogota`) as `YYYY-MM-DD`. */
export function todayInBogota(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);
}
