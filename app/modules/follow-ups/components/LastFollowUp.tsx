import { Clock, FileText } from "lucide-react";
import { daysSince, formatDaysAgo } from "~/modules/students/utils/format";

/** From this many days without a follow-up the date is shown as overdue (red, with a clock). */
export const FOLLOW_UP_OVERDUE_DAYS = 12;

/** "Último seguimiento" cell: "hace N días", red from the overdue threshold, or "Sin registro". */
export function LastFollowUp({ value }: { value?: string | null }) {
  const days = value ? daysSince(value) : null;
  if (days === null) return <span className="text-xs text-muted">Sin registro</span>;
  if (days >= FOLLOW_UP_OVERDUE_DAYS) {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-risk-high">
        <Clock size={13} aria-hidden="true" />
        {formatDaysAgo(days)}
        <span className="sr-only"> (seguimiento vencido)</span>
      </span>
    );
  }
  return <span className="whitespace-nowrap text-xs text-muted">{formatDaysAgo(days)}</span>;
}

/** Row action that opens the "Nuevo seguimiento individual" form. */
export function NewFollowUpButton({ studentName, onClick }: { studentName: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`Nuevo seguimiento de ${studentName}`}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-lg border border-line bg-surface text-ink hover:bg-canvas"
    >
      <FileText size={15} aria-hidden="true" />
    </button>
  );
}
