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
