import { INDICATORS } from "~/modules/follow-ups/constants/tracking";
import { indicatorValueLabel } from "~/modules/follow-ups/utils/tracking";
import type { ApiRiskLevel, RiskAssessment, RiskDimension } from "~/modules/risk/services/riskService";
import { DIMENSION_LABELS, TREND_LABELS, toRiskLevel } from "~/modules/risk/utils/risk";
import { RISK_LABELS } from "~/modules/students/constants/risk";
import type { GradeChange, WellbeingEntry } from "../services/historyService";
import { changeLabel, gradeText } from "./gradeChange";

export interface HistoryPoint {
  /** Milliseconds. */
  x: number;
  /** Null leaves a gap: there was a record, but without a value. */
  y: number | null;
  /** Lines of the tooltip; none on the point that only extends a line up to the last change. */
  detail: string[];
}
export interface HistorySeries { key: string; label: string; points: HistoryPoint[] }

const byDate = (a: HistoryPoint, b: HistoryPoint) => a.x - b.x;

/** One line per cutoff. Each value holds until the next change, so every line reaches the last change of the period. */
export function gradeSeries(changes: GradeChange[]): HistorySeries[] {
  const lines = new Map<string, HistoryPoint[]>();
  for (const change of changes) {
    if (!change.newValue) continue;
    const { grade, cumulativeGrade, notGraded } = change.newValue;
    const before = change.previousValue && gradeText(change.previousValue);
    const after = gradeText(change.newValue);
    const points = lines.get(change.cutoffLabel) ?? [];
    points.push({
      x: Date.parse(change.changedAt),
      y: notGraded ? null : grade ?? cumulativeGrade,
      detail: [`${change.cutoffLabel}: ${before && before !== after ? `${before} → ${after}` : after}`, changeLabel(change), ...(change.reason ? [`Motivo: ${change.reason}`] : [])],
    });
    lines.set(change.cutoffLabel, points);
  }
  const last = Math.max(...changes.map((change) => Date.parse(change.changedAt)));
  return [...lines].sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true })).map(([label, points]) => {
    points.sort(byDate);
    const end = points[points.length - 1];
    return { key: label, label, points: end.x < last ? [...points, { x: last, y: end.y, detail: [] }] : points };
  });
}

export const RISK_SCORES: Record<ApiRiskLevel, number | null> = { NO_DATA: null, MINIMAL: 1, LOW: 2, MODERATE: 3, HIGH: 4 };
/** Names of the vertical axis, from 1. */
export const RISK_AXIS = [RISK_LABELS.minimal, RISK_LABELS.low, RISK_LABELS.moderate, RISK_LABELS.high];
const DIMENSION_ORDER: RiskDimension[] = ["OVERALL", "ACADEMIC", "WELLBEING", "LIFE_PROJECT", "CONDONATION"];

/** One series per dimension with records, the general level first. */
export function riskSeries(items: RiskAssessment[], periodCode: (id: string) => string): HistorySeries[] {
  return DIMENSION_ORDER.flatMap((dimension) => {
    const points = items.filter((item) => item.dimension === dimension).map((item): HistoryPoint => ({
      x: Date.parse(item.calculatedAt),
      y: RISK_SCORES[item.level],
      detail: [RISK_LABELS[toRiskLevel(item.level)], ...(item.trend ? [`Tendencia: ${TREND_LABELS[item.trend]}`] : []), `Periodo ${periodCode(item.periodId)}`],
    })).sort(byDate);
    return points.length ? [{ key: dimension, label: DIMENSION_LABELS[dimension], points }] : [];
  });
}

/** Position of the levels on the 1 to 5 scale, the same one the risk engine of the backend uses. */
const LEVEL_SCORES: Record<string, number> = { LOW: 1, MEDIUM: 3, HIGH: 5 };
function wellbeingScore({ scale, value }: WellbeingEntry): number | null {
  if (scale === "LEVEL") return LEVEL_SCORES[value] ?? null;
  return scale === "NUMERIC" && typeof value === "number" ? value : null;
}

/** One series per indicator of the catalog. Rows from before the scales are only in the detail list. */
export function wellbeingSeries(items: WellbeingEntry[], periodCode: (id: string) => string): HistorySeries[] {
  return INDICATORS.flatMap(({ key, title }) => {
    const points = items.filter((item) => item.indicator === key && item.scale !== null).map((item): HistoryPoint => ({
      x: Date.parse(item.createdAt),
      y: wellbeingScore(item),
      detail: [indicatorValueLabel(item), `Periodo ${periodCode(item.periodId)} · Medición ${item.cycle}`],
    })).sort(byDate);
    return points.length ? [{ key, label: title, points }] : [];
  });
}

/** Dates to write on the axis: real ones, far enough apart to be read. The last one always stays. */
export function dateTicks(dates: number[], max: number): number[] {
  const sorted = [...new Set(dates)].sort((a, b) => b - a);
  const gap = (sorted[0] - sorted[sorted.length - 1]) / Math.max(1, max);
  const ticks: number[] = [];
  for (const date of sorted) if (!ticks.length || ticks[ticks.length - 1] - date >= gap) ticks.push(date);
  return ticks.reverse();
}
