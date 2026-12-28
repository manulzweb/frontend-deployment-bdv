import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { DurationUnit, PlanStatus, TrafficLight } from "../services/planService";

/** Statuses of the F9 flow (functional design, "Estados del plan de condonación"). */
export const PLAN_STATUS_BADGES: StatusBadgeMap<PlanStatus> = {
  DRAFT: { label: "Borrador", variant: "neutral" },
  IN_REVIEW: { label: "En revisión", variant: "warning" },
  REJECTED: { label: "Rechazado", variant: "danger" },
  RETURNED: { label: "Devuelto al estudiante", variant: "warning" },
  CORRECTED: { label: "Corregido por el estudiante", variant: "warning" },
  APPROVED: { label: "Aprobado", variant: "success" },
  IN_PROGRESS: { label: "En ejecución", variant: "success" },
  REPORT_SUBMITTED: { label: "Informe presentado", variant: "warning" },
  COMPLETED: { label: "Cumplido", variant: "success" },
  PARTIAL: { label: "Parcial", variant: "warning" },
  ANNULLED: { label: "Anulado", variant: "neutral" },
  NOT_COMPLETED: { label: "Incumplido", variant: "danger" },
};

/** Waiting for review, or approved and not evaluated yet: the student cannot have another plan meanwhile. */
const ACTIVE_PLAN_STATUSES: readonly PlanStatus[] = ["IN_REVIEW", "APPROVED", "IN_PROGRESS", "REPORT_SUBMITTED"];
export const isActivePlan = (plan: { status: PlanStatus }) => ACTIVE_PLAN_STATUSES.includes(plan.status);

/** The same statuses worded for the student, who never gets REJECTED: the backend shows it in review. */
export const STUDENT_PLAN_STATUS_BADGES: StatusBadgeMap<PlanStatus> = {
  ...PLAN_STATUS_BADGES,
  RETURNED: { label: "Devuelto para corregir", variant: "danger" },
  CORRECTED: { label: "Corrección enviada", variant: "warning" },
};

/** Outcome of the final evaluation (F9 step 8): COMPLETED is green, PARTIAL yellow, NOT_COMPLETED red. */
export const TRAFFIC_LIGHT_LABELS: Record<TrafficLight, string> = { GREEN: "Verde", YELLOW: "Amarillo", RED: "Rojo" };

/** Modalities the scholarship approves; the backend stores the name as written here. */
export const PLAN_MODALITIES = [
  "Acompañamiento académico",
  "Formación ciudadana y liderazgo",
  "Investigación e innovación social",
  "Prácticas profesionales",
  "Proyectos de emprendimiento social",
  "Proyectos especiales aprobados por el Comité de Condonación",
  "Servicio social comunitario",
] as const;

const UNITS: Record<DurationUnit, [string, string]> = {
  HOURS: ["hora", "horas"],
  DAYS: ["día", "días"],
  WEEKS: ["semana", "semanas"],
  MONTHS: ["mes", "meses"],
};

/** "12 semanas", "1 mes". */
export function durationLabel(value: number, unit: DurationUnit): string {
  const [one, many] = UNITS[unit];
  return `${value.toLocaleString("es-CO")} ${value === 1 ? one : many}`;
}

const dateFormat = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** A calendar date (`YYYY-MM-DD`) as "6 abr 2026"; read in UTC so the day does not shift. */
export function planDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return "—";
  const part = (type: Intl.DateTimeFormatPartTypes) => dateFormat.formatToParts(date).find((p) => p.type === type)?.value ?? "";
  return `${part("day")} ${part("month").replace(".", "")} ${part("year")}`;
}
