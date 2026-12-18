import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { StudentStatus } from "../types/student.types";

/** Labels of section 5.1 of the functional design. */
export const STUDENT_STATUS_BADGES: StatusBadgeMap<StudentStatus> = {
  ACTIVE: { label: "Activo", variant: "success" },
  DEFERRED: { label: "Aplazado", variant: "warning" },
  SUSPENDED: { label: "Congelado", variant: "warning" },
  BENEFIT_LOST: { label: "Retirado", variant: "neutral" },
  WITHDRAWN: { label: "Retirado", variant: "neutral" },
  GRADUATED: { label: "Condonado", variant: "success" },
  CONDONED: { label: "Condonado", variant: "success" },
};

export const STUDENT_STATUSES = ["ACTIVE", "DEFERRED", "SUSPENDED", "WITHDRAWN", "GRADUATED"] as StudentStatus[];

/** An active student is a "Beneficiario"; with any other status, an "Estudiante". */
export const studentTypeLabel = (status: StudentStatus) => (status === "ACTIVE" ? "Beneficiario" : "Estudiante");

export function isStudentStatus(value: string | null): value is StudentStatus {
  return value !== null && Object.prototype.hasOwnProperty.call(STUDENT_STATUS_BADGES, value);
}

/** Allowed status transitions (functional design, section 5.1). */
export const STUDENT_STATUS_TRANSITIONS: Record<StudentStatus, StudentStatus[]> = {
  ACTIVE: ["DEFERRED", "SUSPENDED", "GRADUATED", "WITHDRAWN"],
  DEFERRED: ["ACTIVE"],
  SUSPENDED: ["ACTIVE", "BENEFIT_LOST"],
  BENEFIT_LOST: [],
  WITHDRAWN: [],
  GRADUATED: [],
  CONDONED: [],
};

/** A status with no way out: moving there cannot be undone from the interface. */
export const isTerminalStatus = (status: StudentStatus) => STUDENT_STATUS_TRANSITIONS[status].length === 0;

/** Page size sent to the backend (it accepts 1–100). */
export const STUDENTS_PAGE_SIZE = 20;
