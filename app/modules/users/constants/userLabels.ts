import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { UserRole, UserStatus } from "../schemas/userSchemas";

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "Administrador",
  SUPERVISOR: "Supervisor",
  IES_OPERATOR: "Operador IES",
  STUDENT: "Estudiante",
};

export const USER_STATUS_BADGES: StatusBadgeMap<UserStatus> = {
  ACTIVE: { label: "Activo", variant: "success" },
  INACTIVE: { label: "Inactivo", variant: "neutral" },
};
