/** Extracts YYYY-MM-DD from an ISO or date-only string for HTML date inputs. */
export function toDateInputValue(value?: string | null): string {
  if (!value) return "";
  return value.slice(0, 10);
}

/** Formats an ISO or YYYY-MM-DD date as DD/MM/YYYY without timezone shifts. */
export function formatDisplayDate(value?: string | null): string {
  const isoDate = toDateInputValue(value);
  const parts = isoDate.split("-");
  if (parts.length !== 3) return value || "—";
  const [year, month, day] = parts;
  return `${day}/${month}/${year}`;
}
