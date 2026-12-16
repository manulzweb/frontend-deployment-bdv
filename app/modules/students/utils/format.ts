/** Formats integers with the Colombian thousands separator: 1248 → "1.248". */
export function formatNumber(value: number): string {
  return value.toLocaleString("es-CO");
}

/** Formats a `YYYY-MM-DD` calendar day as "01 ago 2026" without shifting the day by time zone. */
export function formatCalendarDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Whole days elapsed since an ISO date-time; `null` if the value is not a valid date. */
export function daysSince(value: string, now: Date = new Date()): number | null {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((now.getTime() - time) / 86_400_000));
}

/** "hoy", "hace 1 día", "hace 18 días". */
export function formatDaysAgo(days: number): string {
  if (days === 0) return "hoy";
  return days === 1 ? "hace 1 día" : `hace ${formatNumber(days)} días`;
}

/** Two-letter initials for the avatar: "Ana Sofía Vargas" → "AV". */
export function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}
