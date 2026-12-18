/** Formats integers with the Colombian thousands separator: 1248 → "1.248". */
export function formatNumber(value: number): string {
  return value.toLocaleString("es-CO");
}

/** Formats a `YYYY-MM-DD` calendar day as "01 ago 2026" without shifting the day by time zone. */
export function formatCalendarDate(value: string, monthStyle: "short" | "long" = "short"): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("es-CO", {
    day: "2-digit",
    month: monthStyle,
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Formats an ISO instant in Bogotá time: "15 dic 2026, 8:46 a. m.". */
export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Bogota",
  });
}

/** Today in Bogotá as `YYYY-MM-DD` (the default effective date of a status change). */
export function todayInBogota(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** First letter used to group the directory like Contacts; accents fold into their base letter. */
export function groupLetter(fullName: string): string {
  const letter = fullName.trim().charAt(0).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  return /[A-ZÑ]/.test(letter) ? letter : "#";
}

/** "1 beneficiario" / "3 beneficiarios". */
export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${formatNumber(count)} ${count === 1 ? singular : pluralForm}`;
}

export function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

/** Whole calendar days from the given ISO date to today in the browser. */
export function daysSince(value: string, now = new Date()): number | null {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const start = Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.floor((today - start) / 86_400_000));
}

export function formatDaysAgo(days: number): string {
  if (days === 0) return "Hoy";
  if (days === 1) return "Hace 1 día";
  return `Hace ${formatNumber(days)} días`;
}
