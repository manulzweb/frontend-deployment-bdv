import type { StatusBadgeMap } from "~/shared/components/StatusBadge";
import type { AcademicStatus, ClosureStatus, RiskLevel } from "../services/closureService";

/** Statuses of a tracking record on its way to closure. */
export const CLOSURE_STATUS_BADGES: StatusBadgeMap<ClosureStatus> = {
  OPEN: { label: "Abierta", variant: "neutral" },
  CLOSURE_REQUESTED: { label: "Cierre solicitado", variant: "warning" },
  CORRECTION_PENDING: { label: "Pendiente de corrección", variant: "danger" },
  CLOSED: { label: "Cerrada", variant: "success" },
};

export const ACADEMIC_STATUS_BADGES: StatusBadgeMap<AcademicStatus> = {
  PASSED: { label: "Aprobado", variant: "success" },
  AT_RISK: { label: "En riesgo", variant: "warning" },
  FAILED: { label: "Reprobado", variant: "danger" },
  IN_PROGRESS: { label: "En curso", variant: "neutral" },
};

export const RISK_LEVEL_BADGES: StatusBadgeMap<RiskLevel> = {
  NO_DATA: { label: "Sin información", variant: "neutral" },
  MINIMAL: { label: "Mínimo", variant: "success" },
  LOW: { label: "Bajo", variant: "success" },
  MODERATE: { label: "Moderado", variant: "warning" },
  HIGH: { label: "Alto", variant: "danger" },
};
