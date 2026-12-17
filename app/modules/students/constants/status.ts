import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { StudentStatus } from "../types/student.types";

/** Labels of section 5.1 of the functional design. */
export const STUDENT_STATUS_BADGES: StatusBadgeMap<StudentStatus> = {
  ACTIVE: { label: "Activo", variant: "success" },
  DEFERRED: { label: "Congelado / aplazado", variant: "warning" },
  SUSPENDED: { label: "Suspendido", variant: "warning" },
  BENEFIT_LOST: { label: "Perdió beneficio", variant: "danger" },
  WITHDRAWN: { label: "Retirado", variant: "neutral" },
  GRADUATED: { label: "Egresado", variant: "success" },
  CONDONED: { label: "Condonado", variant: "neutral" },
};

export const STUDENT_STATUSES = Object.keys(STUDENT_STATUS_BADGES) as StudentStatus[];

export function isStudentStatus(value: string | null): value is StudentStatus {
  return value !== null && (STUDENT_STATUSES as string[]).includes(value);
}

/** Allowed status transitions (functional design, section 5.1). */
export const STUDENT_STATUS_TRANSITIONS: Record<StudentStatus, StudentStatus[]> = {
  ACTIVE: ["DEFERRED", "SUSPENDED", "GRADUATED", "WITHDRAWN"],
  DEFERRED: ["ACTIVE"],
  SUSPENDED: ["ACTIVE", "BENEFIT_LOST"],
  BENEFIT_LOST: [],
  WITHDRAWN: [],
  GRADUATED: ["CONDONED"],
  CONDONED: [],
};

/** A status with no way out: moving there cannot be undone from the interface. */
export const isTerminalStatus = (status: StudentStatus) => STUDENT_STATUS_TRANSITIONS[status].length === 0;

/** Page size sent to the backend (it accepts 1–100). */
export const STUDENTS_PAGE_SIZE = 20;
