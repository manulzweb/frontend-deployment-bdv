import type { Usuario } from "~/features/auth/schemas";
import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { Student, StudentStatus, StatusCause, StatusChange } from "../types/student.types";

export const STUDENT_STATUS_BADGES: StatusBadgeMap<StudentStatus> = {
  ACTIVE: { label: "Activo", variant: "success" },
  SUSPENDED: { label: "Suspendido", variant: "warning" },
  WITHDRAWN: { label: "Perdió el beneficio", variant: "neutral" },
  GRADUATED: { label: "Condonado", variant: "success" },
};

export const STUDENT_STATUSES = ["ACTIVE", "SUSPENDED", "WITHDRAWN", "GRADUATED"] as const;
export const STATUS_CAUSES = ["SUSPENSION", "DEFERRAL", "WITHDRAWAL", "BENEFIT_LOSS", "GRADUATION", "CONDONATION"] as const;

export const STATUS_CAUSE_LABELS: Record<StatusCause, string> = {
  SUSPENSION: "Suspensión",
  DEFERRAL: "Congelamiento",
  WITHDRAWAL: "Retiro voluntario",
  BENEFIT_LOSS: "Pérdida del beneficio",
  GRADUATION: "Egreso",
  CONDONATION: "Condonación",
};

export const statusLabel = (status: StudentStatus) => STUDENT_STATUS_BADGES[status].label;

export const studentTypeLabel = (status: StudentStatus) => status === "ACTIVE" ? "Beneficiario" : "Estudiante";

export function isStudentStatus(value: string | null): value is StudentStatus {
  return value !== null && Object.hasOwn(STUDENT_STATUS_BADGES, value);
}

export const MANUAL_CHANGES: StatusChange[] = [
  { status: "ACTIVE" },
  { status: "SUSPENDED", cause: "SUSPENSION" },
  { status: "SUSPENDED", cause: "DEFERRAL" },
  { status: "WITHDRAWN", cause: "WITHDRAWAL" },
  { status: "WITHDRAWN", cause: "BENEFIT_LOSS" },
  { status: "GRADUATED", cause: "GRADUATION" },
];

export function statusOptions({ status, statusCause }: Pick<Student, "status" | "statusCause">,
  user: Pick<Usuario, "rol" | "permisos"> | null): StatusChange[] {
  if (!user || status === "GRADUATED") return [];
  const admin = user.rol === "ADMIN";
  if (status === "WITHDRAWN") {
    return statusCause === "BENEFIT_LOSS" && (admin || user.rol === "SUPERVISOR") &&
      user.permisos.includes("beneficio:revertir") ? [{ status: "SUSPENDED", cause: "SUSPENSION" }] : [];
  }
  if ((!admin && user.rol !== "OPERADOR") || !user.permisos.includes("estudiantes:gestionar")) return [];
  return MANUAL_CHANGES.filter(change => {
    if (change.cause === "BENEFIT_LOSS") return admin && status === "SUSPENDED" && statusCause === "SUSPENSION";
    if (!admin && change.status === "GRADUATED") return false;
    return status === "ACTIVE" ? change.status !== "ACTIVE" : ["ACTIVE", "WITHDRAWN"].includes(change.status);
  });
}

export const isTerminalStatus = (change: StatusChange) => change.status === "GRADUATED" || change.cause === "WITHDRAWAL";
export const STUDENTS_PAGE_SIZE = 20;
