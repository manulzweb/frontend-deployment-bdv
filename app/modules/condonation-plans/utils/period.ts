import type { AcademicPeriod } from "~/modules/periods/types/period.types";

const byStart = (a: AcademicPeriod, b: AcademicPeriod) => a.startDate.localeCompare(b.startDate);

/**
 * The period of a new plan: the open one (the latest if there are several), else the next scheduled
 * one. A closed period, or a scheduled one whose dates went by, never takes new plans.
 */
export function planPeriod(periods: AcademicPeriod[], now: Date = new Date()): AcademicPeriod | undefined {
  const open = periods.filter((period) => period.status === "OPEN").sort(byStart);
  if (open.length > 0) return open[open.length - 1];
  return periods.filter((period) => period.status === "SCHEDULED" && new Date(period.endDate) >= now).sort(byStart)[0];
}

/** The year of a period: the one in its code ("2026-2" → 2026), else the one it starts in. */
export function periodYear(period: AcademicPeriod): number {
  return Number(/^\s*(\d{4})\b/.exec(period.code)?.[1] ?? period.startDate.slice(0, 4));
}
