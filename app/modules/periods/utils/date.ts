/**
 * The backend reads a date-only value as a day in Bogotá (UTC−5) and returns
 * ISO datetimes in UTC. An end-of-day limit such as 2027-01-31 comes back as
 * "2027-02-01T04:59:59.999Z", so the day must be read in Bogotá, not sliced.
 */
const PROGRAM_TIME_ZONE = "America/Bogota";

// en-CA formats as YYYY-MM-DD.
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: PROGRAM_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** YYYY-MM-DD in Bogotá, for HTML date inputs and comparisons. */
export function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dayFormatter.format(date);
}

/** DD/MM/YYYY in Bogotá. */
export function formatDisplayDate(value?: string | null): string {
  const day = toDateInputValue(value);
  if (!day) return value || "—";
  const [year, month, dayOfMonth] = day.split("-");
  return `${dayOfMonth}/${month}/${year}`;
}

const monthLabels = new Map(Array.from({ length: 12 }, (_, month) => {
  const date = new Date(2026, month, 15);
  const label = date.toLocaleDateString("es-CO", { month: "long" });
  return [date.toLocaleDateString("en-US", { month: "long" }).toLowerCase(), label[0].toUpperCase() + label.slice(1)] as const;
}));

/** Translate standalone month names only, preserving custom window titles. */
export function displayWindowName(name: string): string {
  return monthLabels.get(name.trim().toLowerCase()) ?? name;
}

/** Months allowed by the backend for student self-report windows (Colombia time). */
export const SELF_REPORT_MONTHS = [
  { value: "03", label: "Marzo", days: 31 },
  { value: "06", label: "Junio", days: 30 },
  { value: "09", label: "Septiembre", days: 30 },
  { value: "12", label: "Diciembre", days: 31 },
] as const;

const ALLOWED_SELF_REPORT_MONTH_VALUES = new Set<string>(
  SELF_REPORT_MONTHS.map((m) => m.value),
);

export interface SelfReportMonthOption {
  value: string;
  label: string;
  startDate: string;
  endDate: string;
}

/** Returns the YYYY-MM options for allowed self-report months overlapping [periodStart, periodEnd]. */
export function getAvailableSelfReportMonths(
  periodStart?: string,
  periodEnd?: string,
): SelfReportMonthOption[] {
  const start = toDateInputValue(periodStart);
  const end = toDateInputValue(periodEnd);
  if (!start || !end || start > end) return [];

  const startYear = Number(start.slice(0, 4));
  const endYear = Number(end.slice(0, 4));
  const options: SelfReportMonthOption[] = [];

  for (let year = startYear; year <= endYear; year++) {
    for (const month of SELF_REPORT_MONTHS) {
      const monthStart = `${year}-${month.value}-01`;
      const monthEnd = `${year}-${month.value}-${String(month.days).padStart(2, "0")}`;
      if (monthEnd >= start && monthStart <= end) {
        options.push({
          value: `${year}-${month.value}`,
          label: `${month.label} ${year}`,
          startDate: monthStart < start ? start : monthStart,
          endDate: monthEnd > end ? end : monthEnd,
        });
      }
    }
  }
  return options;
}

/** True when both YYYY-MM-DD dates belong to the same year and allowed month (03, 06, 09, 12). */
export function isValidSelfReportMonthRange(
  startDate?: string,
  endDate?: string,
): boolean {
  if (!startDate || !endDate) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return true;
  return (
    startDate.slice(0, 7) === endDate.slice(0, 7) &&
    ALLOWED_SELF_REPORT_MONTH_VALUES.has(startDate.slice(5, 7))
  );
}
