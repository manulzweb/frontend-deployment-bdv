import { describe, expect, it } from "vitest";
import type { RiskAssessment } from "~/modules/risk/services/riskService";
import type { GradeChange, WellbeingEntry } from "../services/historyService";
import { dateTicks, gradeSeries, riskSeries, wellbeingSeries } from "./historySeries";

const at = (day: string) => `2026-08-${day}T10:00:00.000Z`;
const ms = (day: string) => Date.parse(at(day));

describe("gradeSeries", () => {
  const snapshot = (grade: number | null, notGraded = false) => ({
    grade, cumulativeGrade: null, progressPct: null, gradedOn: null, notGraded, notGradedReason: null, notes: null, status: "SUBMITTED" as const,
  });
  const change = (cutoffLabel: string, day: string, before: number | null, after: GradeChange["newValue"], reason: string | null = null): GradeChange => ({
    id: cutoffLabel + day, cutoffLabel, changedByName: null, changedAt: at(day), reason, previousValue: before === null ? null : snapshot(before), newValue: after,
  });

  it("draws one line per cutoff up to the last change", () => {
    const series = gradeSeries([
      change("Corte 2", "20", null, snapshot(4)), change("Corte 1", "10", 3, snapshot(3.5), "Error"), change("Corte 1", "01", null, snapshot(3)),
    ]);
    expect(series.map(({ label, points }) => [label, points.map(({ x, y }) => [x, y])])).toEqual([
      ["Corte 1", [[ms("01"), 3], [ms("10"), 3.5], [ms("20"), 3.5]]], ["Corte 2", [[ms("20"), 4]]],
    ]);
    expect(series[0].points[1].detail).toEqual(["Corte 1: 3 → 3,5", "Corrección", "Motivo: Error"]);
    expect(series[0].points[2].detail).toEqual([]);
  });

  it("leaves a gap without a grade", () => {
    expect(gradeSeries([change("Nota", "01", null, snapshot(null, true))])[0].points[0].y).toBeNull();
  });
});

it("orders the risk by dimension and date, with a gap when there is no data", () => {
  const item = (dimension: RiskAssessment["dimension"], level: RiskAssessment["level"], day: string): RiskAssessment =>
    ({ id: dimension + day, dimension, level, trend: "STABLE", score: null, calculatedAt: at(day), periodId: "p" });
  const series = riskSeries([item("ACADEMIC", "HIGH", "09"), item("OVERALL", "NO_DATA", "09"), item("OVERALL", "LOW", "01")], () => "2026-2");
  expect(series.map(({ label, points }) => [label, points.map(({ y }) => y)])).toEqual([["General", [2, null]], ["Académico", [4]]]);
  expect(series[0].points[0].detail).toEqual(["Bajo", "Tendencia: Estable", "Periodo 2026-2"]);
});

it("places both wellbeing scales from 1 to 5 and leaves out the old rows", () => {
  const entry = (scale: WellbeingEntry["scale"], value: string | number, day: string): WellbeingEntry => ({
    id: day, periodId: "p", cycle: 1, dimension: "WELLBEING", indicator: "PHYSICAL_HEALTH", scale, value, notes: null, createdAt: at(day), updatedAt: at(day),
  });
  const [line] = wellbeingSeries([entry("NUMERIC", 4, "09"), entry("LEVEL", "MEDIUM", "01"), entry(null, "4", "02")], () => "2026-2");
  expect(line.points.map(({ y }) => y)).toEqual([3, 4]);
});

it("spaces the dates of the axis and keeps the last one", () => {
  expect(dateTicks([0, 1, 50, 99, 100, 100], 2)).toEqual([0, 50, 100]);
  expect(dateTicks([7], 3)).toEqual([7]);
});
